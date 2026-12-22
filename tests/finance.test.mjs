import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateQuote, mad } from '../src/server/finance.ts';

test('quotation totals use exact decimal units and round once per step', () => {
  const quote = calculateQuote([{ description: 'Conception', quantity: '1,5', unitPrice: '100.10' }], '10', '20');
  assert.equal(quote.subtotalMinor, 15015n);
  assert.equal(quote.discountMinor, 1502n);
  assert.equal(quote.taxMinor, 2703n);
  assert.equal(quote.totalMinor, 16216n);
  assert.match(mad(quote.totalMinor), /162,16 MAD/);
  assert.throws(() => calculateQuote([{ description: 'Erreur', quantity: '0', unitPrice: '100' }], '0', '0'));
  assert.throws(() => calculateQuote([{ description: 'Erreur', quantity: '1', unitPrice: '100' }], '101', '0'));
});
