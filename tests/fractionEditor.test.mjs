import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFraction, arithmetic, vertical, erase } from '../src/engine/fractionEditor.ts';
import { exprToLatex, renderKatexHtml } from '../src/engine/latexConverter.ts';
import { evaluateExpression } from '../src/engine/mathEngine.ts';

const value = text => evaluateExpression(arithmetic(text), 'DEG', 'CALCULATE').rawValue;
const plain = text => exprToLatex(text).replace(/\\htmlData\{[^}]+\}\{([^{}]+)\}/g, '$1');

test('fraction key provides two grouped slots without visible parentheses', () => {
  const empty = addFraction('', '');
  assert.deepEqual(empty, { text: '⟦⁄⟧', cursor: 1 });
  assert.equal(vertical(empty.text, 1, false), 2);
  assert.equal((exprToLatex(empty.text).match(/square/g) ?? []).length, 2);
  const text = '⟦90+10⁄30+45⟧';
  assert.equal(value(text), 4/3);
  assert.ok(Math.abs(value(text + '+1') - 7/3) < 1e-12);
  assert.match(plain(text), /\\frac\{90 \+ 10\}\{30 \+ 45\}/);
  assert.equal(vertical(text, 6, false), 12);
  assert.equal(vertical(text, 11, true), 5);
  assert.equal(vertical(text, 13, true), undefined);
  for (let i = 0; i <= text.length; i++) {
    const html = renderKatexHtml(exprToLatex(text, i));
    assert.match(html, /lcd-cursor/);
    assert.doesNotMatch(html, /katex-error/);
  }
});

test('wrapping a sum, nested fractions and deletion preserve field boundaries', () => {
  assert.deepEqual(addFraction('90+30', ''), {text:'90+⟦30⁄⟧', cursor:7});
  assert.deepEqual(addFraction('90+⟦30⁄', '⟧'), {text:'⟦90+30⁄⟧', cursor:7});
  assert.equal(value('90+⟦30⁄2⟧'), 105);
  assert.equal(value('⟦90+30⁄2⟧'), 60);
  assert.equal(addFraction('90+sin(30+45)', '').text, '90+⟦sin(30+45)⁄⟧');
  assert.equal(addFraction('90+d/dx(x^2,1)', '').text, '90+⟦d/dx(x^2,1)⁄⟧');
  assert.equal(addFraction('90+10^−2', '').text, '90+⟦10^−2⁄⟧');
  assert.equal(addFraction('90+', '').text, '90+⟦⁄⟧');
  assert.equal(addFraction('⟦1⁄2', '⟧').text, '⟦1⁄⟦2⁄⟧⟧');
  assert.equal(value('⟦1⁄⟦2⁄3⟧⟧'), 1.5);
  assert.equal(vertical('⟦1⁄⟦2⁄3⟧⟧', 5, false), 7);
  assert.equal(erase('⟦⁄⟧', 1).text, '');
  assert.equal(erase('⟦90⁄⟧', 4).text, '90');
  assert.deepEqual(erase('⟦90⁄5⟧', 4), {text:'⟦90⁄5⟧', cursor:3});
  assert.match(plain('12/34'), /\\frac\{12\}\{34\}/);
});

test('calculus displays bounds and evaluation points with editable source positions', () => {
  assert.match(plain('∫(x^2, 0, 1)'), /\\int_\{0\}\^\{1\}/);
  assert.match(plain('d/dx(x^2, 1)'), /\\right\|_\{x=1\}/);
  assert.match(plain('Σ(x, 1, 10)'), /\\sum\\limits_\{x=1\}\^\{10\}/);
  for (const text of ['∫(x^2, 0, 1)d/dx(x^2, 1)', 'Σ(x, 1, 10)', '∫(log(2,3),,1)']) {
    for (let pos = 0; pos <= text.length; pos++) {
      const html = renderKatexHtml(exprToLatex(text, pos));
      assert.match(html, /lcd-cursor/);
      assert.doesNotMatch(html, /katex-error/);
    }
  }
});
