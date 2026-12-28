import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angleHint,
  describeOperands,
  matchesDecimal,
  safeScalarExpression,
} from '../src/lib/calculationHints.ts';
import { getStepByStepSolution, suggestErrorFix, convertToExactForm } from '../src/lib/aiHelper.ts';

let payload, lastBody;
let requests = 0;
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => 'simulation' } });
globalThis.fetch = async (_, options) => {
  requests++;
  lastBody = JSON.parse(options.body);
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });
};

test('offline angle hints understand signs, nested parentheses and pi in trig only', () => {
  for (const expr of ['sin(90)', 'cos(60)', 'tan(45)', 'sin(180)', '2+sin(−30)', 'cos( 270 )'])
    assert.equal(angleHint(expr, 'RAD'), 'DEG', expr);
  for (const expr of ['sin(pi/2)', 'cos(π/3)', 'tan(-2*pi)', 'cos((π+1)/2)'])
    assert.equal(angleHint(expr, 'DEG'), 'RAD', expr);
  for (const expr of [
    'asin(90)',
    'sinh(90)',
    'sin(0)',
    'sin(3)',
    'sin(90.3)',
    'sin(90*x)',
    'sin(π/2)',
    'sin(90)+sin(pi)',
  ])
    assert.equal(angleHint(expr, 'RAD'), null, expr);
  for (const expr of ['π+sin(1)', 'cos(60)', 'spin(π)', 'sin(pitch)', 'tan(1)+pi'])
    assert.equal(angleHint(expr, 'DEG'), null, expr);
  assert.equal(requests, 0);
});
test('share referenced operands only, including the previous answer', () => {
  const input = describeOperands(
    'MatA × MatAns',
    { MatA: { cells: [[1]] }, MatB: { cells: [[99]] } },
    'MatAns',
    { cells: [[2]] },
  );
  assert.match(input, /MatA = \[\[1\]\]/);
  assert.match(input, /MatAns = \[\[2\]\]/);
  assert.doesNotMatch(input, /99/);
});
test('step requests send result and mode and validate every returned step', async () => {
  payload = { title: 'Expand', steps: [{ explanation: 'Square', latex: '2^2=4' }], finalLatex: '4' };
  assert.deepEqual(await getStepByStepSolution('2^2', '4', 'COMPLEX', 'RAD'), payload);
  assert.deepEqual(JSON.parse(lastBody.contents[0].parts[0].text), {
    expression: '2^2',
    result: '4',
    mode: 'COMPLEX',
    angleUnit: 'RAD',
  });
  assert.equal(lastBody.generationConfig.responseMimeType, 'application/json');
  for (const steps of [[], [{}], [{ explanation: 'missing latex' }]]) {
    payload = { ...payload, steps };
    await assert.rejects(() => getStepByStepSolution('1', '1'), /incomplete/);
  }
});
test('fix validates the response and blocks code-like expressions before live preview', async () => {
  payload = { fixedExpression: '2+3', reason: 'Removed duplicate operator' };
  assert.deepEqual(await suggestErrorFix('2+*3', 'Syntax ERROR'), payload);
  payload = { fixedExpression: '2+0', reason: 'Added a zero' };
  await assert.rejects(suggestErrorFix('2+', 'Syntax ERROR', 'CALCULATE DEG'), /changed a number/);
  payload = { fixedExpression: '1/1', reason: 'Avoid division by zero' };
  await assert.rejects(suggestErrorFix('1/0', 'Math ERROR', 'COMPLEX RAD'), /changed a number/);
  payload = { fixedExpression: 'sqrt(16)', reason: 'Closed parenthesis' };
  assert.deepEqual(await suggestErrorFix('sqrt(16', 'Syntax ERROR'), payload);
  payload = { fixedExpression: '2+3' };
  await assert.rejects(() => suggestErrorFix('2+*3', 'Syntax ERROR'), /correction/);
  for (const bad of [
    'x=9',
    'a;2',
    'evaluate("x")',
    'ones(1000000)',
    '[1,2]',
    'x.y',
    '1:1000',
    'x[1]',
    'f(x)=x',
  ])
    assert.equal(safeScalarExpression(bad), false, bad);
  for (const good of ['sin(30)', '1÷2', '√(4)', 'Ans+5', '3+4i', '2∠45'])
    assert.equal(safeScalarExpression(good), true, good);
});
test('a malformed Gemini repair can only drop a redundant trailing parenthesis', async () => {
  payload = { fixedExpression: '(2+2', reason: 'Moved parenthesis' };
  const fix = await suggestErrorFix('2+2)', 'Syntax ERROR', 'CALCULATE DEG');
  assert.equal(fix.fixedExpression, '2+2');
  assert.match(fix.reason, /extra closing/);
  assert.deepEqual(await suggestErrorFix('2+2+)', 'Syntax ERROR', 'CALCULATE DEG'), payload);
  assert.deepEqual(await suggestErrorFix('(2+2)', 'Math ERROR', 'CALCULATE DEG'), payload);
  await assert.rejects(suggestErrorFix('2+3)', 'Syntax ERROR', 'CALCULATE DEG'), /changed a number/);
});

test('only matching finite exact suggestions are accepted', async () => {
  payload = { exactLatex: '\\frac{1}{3}', evaluatableExpression: '1/3' };
  assert.deepEqual(await convertToExactForm('2/6', '0.3333333333'), payload);
  assert.equal(await convertToExactForm('2/6', '0.5'), null);
  for (const evaluatableExpression of ['1/0', 'x=1', '2+', 'Ans', 'sqrt(-1)', '[1]']) {
    payload = { exactLatex: '1', evaluatableExpression };
    assert.equal(await convertToExactForm('1', '1'), null);
  }
  payload = null;
  assert.equal(await convertToExactForm('1', '1'), null);
  assert.match((await convertToExactForm('pi^2', String(Math.PI ** 2))).exactLatex, /\\pi/);
  assert.equal(await convertToExactForm('pi^2', '10'), null);
  assert.equal(await convertToExactForm('pi+0.123', String(Math.PI + 0.123)), null);
  assert.equal(await convertToExactForm('sin(pi)', '0'), null);
  assert.equal(matchesDecimal('sin(30)', '0.5', 'DEG'), true);
  assert.equal(matchesDecimal('sin(30)', '0.5', 'RAD'), false);
  assert.equal(matchesDecimal('pi/2', '1.570796327'), true);
});
