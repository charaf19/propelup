import type { APIRoute } from 'astro';
import { query } from '../../../../server/db';
import { quotePdf } from '../../../../server/quotePdf';
import type { AgencyQuote, QuoteLine } from '../../../../server/quotes';

export const GET: APIRoute = async ({ params }) => {
  const [quote] = await query<AgencyQuote>('SELECT * FROM agency_quotes WHERE id = ?', [params.id || '']);
  if (!quote) return new Response('Devis introuvable.', { status: 404 });
  const lines = await query<QuoteLine>('SELECT * FROM quote_lines WHERE quote_id = ? ORDER BY position', [quote.id]);
  const [client] = quote.client_id ? await query<{ company: string; email: string; address: string; ice: string; rc: string }>('SELECT company, email, address, ice, rc FROM clients WHERE id = ?', [quote.client_id]) : [];
  const [lead] = quote.lead_id ? await query<{ name: string; email: string; company: string }>('SELECT name, email, company FROM leads WHERE id = ?', [quote.lead_id]) : [];
  const recipient = client ? { name: client.company, email: client.email, address: client.address, ice: client.ice, rc: client.rc } : lead ? { name: lead.company || lead.name, email: lead.email, address: '', ice: '', rc: '' } : { name: 'Destinataire indisponible', email: '', address: '', ice: '', rc: '' };
  const bytes = await quotePdf(quote, lines, recipient);
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${quote.quote_number}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
};
