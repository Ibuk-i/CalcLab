import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
});
after(() => server.close());
const { prepareFormula, formulaName, historyChoices, solveFormula } = await server.ssrLoadModule(
  '/src/engine/smartFormula.ts',
);
const { evaluateExpression } = await server.ssrLoadModule('/src/engine/mathEngine.ts');
const { loadFormulas, saveFormulas, DEFAULT_FORMULAS } =
  await server.ssrLoadModule('/src/engine/formulas.ts');
const prepare = (expression, ...symbols) =>
  prepareFormula({
    name: 'Example',
    latex: expression,
    expression,
    variables: symbols.map((symbol) => ({ symbol, label: symbol })),
  });
const solve = (formula, values, scope = {}) => solveFormula(formula, values, 'DEG', scope, DEFAULT_FORMULAS);

test('local evaluation accepts calculator expressions, scope and saved functions', () => {
  const square = prepare('(a+b)^2', 'a', 'b');
  assert.equal(solve(square, ['A+1', 'par(6,3)'], { A: 2 }).value, '25');
  assert.equal(solve(square, ['0', '0']).value, '0');
  assert.equal(solve(square, ['', '1']).value, undefined);
  assert.equal(solve(square, ['1/0', '2']).invalidIndex, 0);
  assert.equal(solve(prepare('sin(theta)', 'theta'), ['30']).text, '0.5');
  assert.ok(solve(prepare('1/x', 'x'), ['0']).error);
});
test('resonance, electrical units and divider parameters stay numeric', () => {
  const current = { ...prepare('V/R', 'V', 'R'), variables: [{ defaultUnit: 'V' }, { defaultUnit: 'Ω' }] };
  assert.equal(solve(current, ['500 mV', '2 ohm']).value, '0.25');
  assert.equal(solve(current, ['500 m', '2 ohm']).invalidIndex, 0);
  const resonant = prepare('1/(2*pi*sqrt(L*C))', 'L', 'C');
  assert.equal(solve(resonant, ['1e-3', '1e-6']).text, '5032.92121');
  assert.equal(solve(prepare('Vin*R2/(R1+R2)', 'Vin', 'R1', 'R2'), ['12', '100', '200']).value, '8');
  assert.equal(solve(prepare('V*A', 'V', 'A'), ['4', '2']).value, '8');
  assert.equal(solve(prepare('J/F', 'J', 'F'), ['4', '2']).value, '2');
});
test('rejects unsafe, undeclared and malformed output before save or evaluation', () => {
  for (const expr of [
    'x=3',
    'x;2',
    'x+z',
    'x[1]',
    'evaluate(x)',
    'import(x)',
    'x.y',
    'x:100',
    'x+',
    'sqrt(x,2);x',
    '[x]',
    'x!',
  ])
    assert.throws(() => prepare(expr, 'x'), expr);
  assert.throws(() => prepare('x', 'x', 'x'));
  assert.throws(() => prepare('x', 'x', 'unused'));
});
test('matching memory, labeled history, recent numbers and units', () => {
  const rows = [
    ['1+2', '3'],
    ['prev', '4', 'A'],
    ['bad', 'Syntax ERROR'],
    ['volts', '6 V'],
    ['complex', '2+i'],
  ].map(([expression, resultSummary, label]) => ({ expression, resultSummary, label }));
  const choices = historyChoices({ symbol: 'A', defaultUnit: 'V' }, { A: 5, B: 0 }, rows);
  assert.deepEqual(
    choices.map((entry) => entry.value),
    ['5', '4', '3', '6', '0'],
  );
});
test('save and reload preserve built-ins, avoid collisions, and need no network', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) },
  });
  const name = formulaName('Voltage divider', DEFAULT_FORMULAS);
  const formula = { id: 'demo', name, ...prepare('Vin*R2/(R1+R2)', 'Vin', 'R1', 'R2') };
  saveFormulas([...DEFAULT_FORMULAS, formula]);
  const loaded = loadFormulas();
  assert.deepEqual(loaded.slice(0, 2), DEFAULT_FORMULAS);
  assert.notEqual(formulaName('Voltage divider', loaded), name);
  assert.equal(evaluateExpression(name + '(12,100,200)', 'DEG', 'CALCULATE', {}, loaded).rawValue, 8);
  saveFormulas([formula]);
  assert.deepEqual(loadFormulas(), [formula]);
  saveFormulas([null, {}, formula]);
  assert.deepEqual(loadFormulas(), [formula]);
});
