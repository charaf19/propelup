import { FormError } from './forms.ts';

export interface QuoteLineInput { description: string; quantity: string; unitPrice: string; }
export interface QuoteLine { description: string; quantityMilli: bigint; unitPriceMinor: bigint; totalMinor: bigint; }
export interface QuoteTotals { lines: QuoteLine[]; subtotalMinor: bigint; discountBps: bigint; discountMinor: bigint; taxBps: bigint; taxMinor: bigint; totalMinor: bigint; }

function decimal(value: string, maxWhole: number, precision: number, label: string) {
  const normalized = value.trim().replace(',', '.');
  if (!new RegExp(`^\\d{1,${maxWhole}}(?:\\.\\d{1,${precision}})?$`).test(normalized)) throw new FormError(`${label} invalide.`);
  const [whole, fractional = ''] = normalized.split('.');
  return BigInt(whole) * 10n ** BigInt(precision) + BigInt(fractional.padEnd(precision, '0'));
}
function roundDiv(numerator: bigint, denominator: bigint) { return (numerator + denominator / 2n) / denominator; }
export function calculateQuote(input: QuoteLineInput[], discount: string, tax: string): QuoteTotals {
  if (input.length < 1 || input.length > 20) throw new FormError('Saisissez entre 1 et 20 lignes de devis.');
  const lines = input.map((item): QuoteLine => {
    const description = item.description.trim();
    if (!description || description.length > 500) throw new FormError('Description de ligne invalide.');
    const quantityMilli = decimal(item.quantity, 6, 3, 'Quantité');
    const unitPriceMinor = decimal(item.unitPrice, 8, 2, 'Prix unitaire');
    if (quantityMilli <= 0n) throw new FormError('La quantité doit être positive.');
    return { description, quantityMilli, unitPriceMinor, totalMinor: roundDiv(quantityMilli * unitPriceMinor, 1000n) };
  });
  const discountBps = decimal(discount || '0', 3, 2, 'Remise');
  const taxBps = decimal(tax || '0', 3, 2, 'Taux de TVA');
  if (discountBps > 10000n || taxBps > 10000n) throw new FormError('Le pourcentage doit être compris entre 0 et 100.');
  const subtotalMinor = lines.reduce((sum, item) => sum + item.totalMinor, 0n);
  if (subtotalMinor > BigInt(Number.MAX_SAFE_INTEGER)) throw new FormError('Le montant du devis dépasse la limite autorisée.');
  const discountMinor = roundDiv(subtotalMinor * discountBps, 10000n);
  const taxMinor = roundDiv((subtotalMinor - discountMinor) * taxBps, 10000n);
  const totalMinor = subtotalMinor - discountMinor + taxMinor;
  if (totalMinor > BigInt(Number.MAX_SAFE_INTEGER)) throw new FormError('Le montant du devis dépasse la limite autorisée.');
  return { lines, subtotalMinor, discountBps, discountMinor, taxBps, taxMinor, totalMinor };
}
export function mad(minor: bigint | number) {
  const amount = BigInt(minor);
  return new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 0 }).format(Number(amount / 100n)) + ',' + String(amount % 100n).padStart(2, '0') + ' MAD';
}
