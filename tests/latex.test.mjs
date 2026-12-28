import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exprToLatex } from '../src/engine/latexConverter.ts';

test('keypad powers and degrees stop at the token boundary', () => {
  for (const symbol of ['²', '³', '⁻¹', '°']) {
    assert.doesNotMatch(exprToLatex('(2+3)' + symbol, 5 + symbol.length), /undefined/);
    assert.match(exprToLatex('x' + symbol + 'sin(30)'), /\\sin/);
  }
});

test('signed exponents leave subsequent terms on the baseline', () => {
  assert.match(exprToLatex('x^2-9'), /\^\{2\}/);
  assert.match(exprToLatex('3.6×10^−5+2'), /10\^\{−5\}/);
});
