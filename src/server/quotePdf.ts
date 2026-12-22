import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { mad } from './finance';
import { quoteStatuses, type AgencyQuote, type QuoteLine } from './quotes';

type Recipient = { name: string; email: string; address: string; ice: string; rc: string };
const ink = rgb(0.08, 0.12, 0.2);
const muted = rgb(0.36, 0.41, 0.49);
const coral = rgb(0.95, 0.38, 0.29);
const width = 595.28;
const height = 841.89;
const margin = 46;

async function fontData() {
  for (const path of [resolve('public/assets/fonts/inter-pdf.ttf'), resolve('dist/client/assets/fonts/inter-pdf.ttf')]) {
    try { return await readFile(path); } catch { /* Try the packaged asset. */ }
  }
  throw new Error('PDF font missing from deployment.');
}
function safe(value: string, font: PDFFont) {
  return Array.from(value.replace(/[\t\r]/g, ' ')).map(character => {
    try { font.encodeText(character); return character; } catch { return '?'; }
  }).join('');
}
function wrap(value: string, font: PDFFont, size: number, maxWidth: number) {
  const result: string[] = [];
  for (const paragraph of value.split('\n')) {
    let current = '';
    for (const word of safe(paragraph, font).split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { current = candidate; continue; }
      if (current) result.push(current);
      current = word;
      while (font.widthOfTextAtSize(current, size) > maxWidth && current.length > 1) {
        let cut = current.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(current.slice(0, cut), size) > maxWidth) cut--;
        result.push(current.slice(0, cut));
        current = current.slice(cut);
      }
    }
    if (current) result.push(current);
    if (!paragraph.trim()) result.push('');
  }
  return result;
}

export async function quotePdf(quote: AgencyQuote, lines: QuoteLine[], recipient: Recipient) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await fontData(), { subset: true });
  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;
  function newPage() {
    page = pdf.addPage([width, height]); pages.push(page);
    page.drawRectangle({ x: 0, y: height - 14, width, height: 14, color: coral });
    page.drawText('PROPELUP', { x: margin, y: height - 60, size: 19, font, color: ink });
    page.drawText('AGENCY', { x: margin + 119, y: height - 59, size: 8, font, color: coral });
    y = height - 94;
  }
  function text(value: string, x: number, fontSize = 10, color = ink) {
    page.drawText(safe(value, font), { x, y, size: fontSize, font, color });
  }
  function amount(value: bigint | number, right: number, maxWidth: number) {
    const label = safe(mad(value).replace(' MAD', ''), font);
    let size = 9;
    while (size > 6 && font.widthOfTextAtSize(label, size) > maxWidth) size--;
    page.drawText(label, { x: right - font.widthOfTextAtSize(label, size), y, size, font, color: ink });
  }
  function paragraph(value: string, x: number, maxWidth: number, fontSize = 10, lineHeight = 16) {
    for (const line of wrap(value, font, fontSize, maxWidth)) {
      if (y < 70) newPage();
      if (line) text(line, x, fontSize);
      y -= lineHeight;
    }
  }
  newPage();
  text(`DEVIS ${quote.quote_number}`, margin, 20); y -= 23;
  text(`Statut : ${quoteStatuses[quote.status]}`, margin, 9, muted); y -= 26;
  if (quote.status === 'draft') { text('BROUILLON - NON ENVOYÉ', margin, 11, coral); y -= 24; }
  text(`Émis le ${quote.issued_at}`, margin, 9, muted);
  text(`Valable jusqu'au ${quote.expires_at}`, 330, 9, muted); y -= 32;
  text('DESTINATAIRE', margin, 9, coral); y -= 18;
  paragraph(recipient.name, margin, 480, 12, 18);
  if (recipient.email) paragraph(recipient.email, margin, 480, 9, 15);
  if (recipient.address) paragraph(recipient.address, margin, 480, 9, 15);
  if (recipient.ice) paragraph(`ICE : ${recipient.ice}`, margin, 480, 9, 15);
  if (recipient.rc) paragraph(`RC : ${recipient.rc}`, margin, 480, 9, 15);
  y -= 20;
  text('PROJET', margin, 9, coral); y -= 19;
  paragraph(quote.title, margin, 500, 13, 20); y -= 20;
  function tableHeader() {
    page.drawRectangle({ x: margin, y: y - 8, width: width - 2 * margin, height: 30, color: ink });
    page.drawText('PRESTATION', { x: margin + 10, y, size: 8, font, color: rgb(1,1,1) });
    page.drawText('QTÉ', { x: 320, y, size: 8, font, color: rgb(1,1,1) });
    page.drawText('PRIX (MAD)', { x: 375, y, size: 8, font, color: rgb(1,1,1) });
    page.drawText('TOTAL (MAD)', { x: 460, y, size: 8, font, color: rgb(1,1,1) });
    y -= 37;
  }
  tableHeader();
  for (const line of lines) {
    const description = wrap(line.description, font, 9, 250);
    const rowHeight = Math.max(31, description.length * 14 + 12);
    if (y - rowHeight < 140) { newPage(); tableHeader(); }
    let lineY = y;
    for (const segment of description) { page.drawText(segment, { x: margin + 8, y: lineY, size: 9, font, color: ink }); lineY -= 14; }
    text(new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 3 }).format(Number(line.quantity_milli)/1000), 320, 9);
    amount(line.unit_price_minor, 455, 85);
    amount(line.line_total_minor, width - margin - 5, 89);
    y -= rowHeight;
    page.drawLine({ start: { x: margin, y: y + 8 }, end: { x: width - margin, y: y + 8 }, thickness: .5, color: rgb(.82,.85,.88) });
  }
  if (y < 210) newPage();
  y -= 14;
  const totals = [
    ['Sous-total', mad(quote.subtotal_minor)],
    [`Remise (${Number(quote.discount_bps)/100} %)`, `- ${mad(quote.discount_minor)}`],
    [`TVA (${Number(quote.tax_bps)/100} %)`, mad(quote.tax_minor)],
    ['TOTAL TTC', mad(quote.total_minor)],
  ];
  for (const [label, total] of totals) { text(label, 345, label === 'TOTAL TTC' ? 11 : 9); page.drawText(safe(total, font), { x: width - margin - font.widthOfTextAtSize(safe(total, font), label === 'TOTAL TTC' ? 11 : 9), y, size: label === 'TOTAL TTC' ? 11 : 9, font, color: ink }); y -= label === 'TOTAL TTC' ? 30 : 22; }
  if (quote.payment_terms) { if (y < 110) newPage(); text('CONDITIONS DE PAIEMENT', margin, 9, coral); y -= 18; paragraph(quote.payment_terms, margin, 500, 9, 14); y -= 15; }
  if (quote.terms) { if (y < 110) newPage(); text('CONDITIONS', margin, 9, coral); y -= 18; paragraph(quote.terms, margin, 500, 9, 14); }
  pages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: margin, y: 48 }, end: { x: width - margin, y: 48 }, thickness: .5, color: rgb(.82,.85,.88) });
    sheet.drawText(`PropelUp Agency  |  ${quote.quote_number}`, { x: margin, y: 30, size: 8, font, color: muted });
    sheet.drawText(`${index + 1} / ${pages.length}`, { x: width - margin - 28, y: 30, size: 8, font, color: muted });
  });
  pdf.setTitle(`Devis ${quote.quote_number} - PropelUp Agency`);
  pdf.setAuthor('PropelUp Agency');
  return pdf.save();
}
