import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapToStandardValue as snap, formatComponent } from '../src/lib/componentSnapper.ts';
import { reportText } from '../src/lib/report.ts';

test('component series, decade transitions and signed relative error', () => {
  assert.equal(snap(9550).nearest, 9100);
  assert.equal(snap(9600).nearest, 10000);
  assert.equal(snap(900, 'E12').nearest, 820);
  assert.equal(snap(900).nearest, 910);
  assert.deepEqual(snap(250), { nearest: 240, lower: 240, upper: 270, percentError: -4, formatted: '240' });
  for (const n of [1e-12, 47e-9, 2.2e-6, 1e9]) assert.equal(snap(n).percentError, 0);
  assert.equal(formatComponent(47e-9, 'F'), '47 nF');
  assert.equal(formatComponent(2200, 'Ω'), '2.2 kΩ');
  assert.equal(formatComponent(1e-3, 'H'), '1 mH');
  for (const value of [0, -1, Infinity, NaN]) assert.throws(() => snap(value));
});
test('report uses displayed LaTeX and only includes supplied steps', () => {
  const plain = reportText('2+3', '5');
  assert.equal(plain, '**Expression:** `2+3`\n\n**Result:** $5$');
  const report = reportText('2+3', '5', {
    steps: [{ explanation: 'Add.', latex: '2+3=5' }],
    finalLatex: '5',
  });
  assert.ok(report.includes('1. Add. $2+3=5$'));
});
