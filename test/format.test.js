import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, formatMoney, cash } from '../src/format.js';

test('money: rounded, grouped, the currency first, a minus sign before it', () => {
  assert.equal(formatMoney(1234567.4, '£'), '£1,234,567');
  assert.equal(formatMoney(-2500, '$'), '−$2,500');
  assert.equal(cash({ scenario: { currency: '£' } }, 50000), '£50,000');
  assert.equal(cash({}, 7), '$7', 'dollars when a game has no scenario');
});

test('escaping for HTML', () => {
  assert.equal(esc('Chesapeake & Western <"x">'), 'Chesapeake &amp; Western &lt;&quot;x&quot;&gt;');
  assert.equal(esc(3), '3');
});
