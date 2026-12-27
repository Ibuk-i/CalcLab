import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Reference examples from fx-570_991EX_EN.pdf. Additional edge cases and
// CalcLab-only modes use analytic results or deterministic inputs.
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
})
const load = (name) => server.ssrLoadModule('/src/engine/' + name + '.ts')
const [m, b, v, s, d, g, p] = await Promise.all(
  ['mathEngine', 'baseNEngine', 'matrixVectorEngine', 'solvers', 'statsDist', 'graphEngine', 'panelMath'].map(
    load,
  ),
)
let mode,
  passed = 0,
  failed = 0
const suite = (name) => {
  mode = name
  console.log(name)
}
function check(label, run, expected, tol = 1e-9) {
  try {
    const actual = run()
    if (typeof expected === 'number')
      assert.ok(
        Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
        actual + ' expected ' + expected,
      )
    else assert.deepEqual(actual, expected)
    passed++
  } catch (e) {
    failed++
    console.error(mode, label, e.message.slice(0, 200))
  }
}
const calc = (x, u = 'DEG') => m.evaluateExpression(x, u, 'CALCULATE')
suite('Calculate')
for (const [x, y] of Object.entries({
  '2+3×4': 14,
  '(5+3)!': 40320,
  'sin(30)': 0.5,
  'cos(90)': 0,
  'tan(45)': 1,
  'asin(0.5)': 30,
  'log(100)': 2,
  'ln(e)': 1,
  '√(81)': 9,
  'nCr(5,2)': 10,
  'nPr(5,2)': 20,
  '∫(x^2,0,3)': 9,
  'Σ(x,1,5)': 15,
  'd/dx(x^2,3)': 6,
  '2⁻¹': 0.5,
  '(-3)²': 9,
}))
  check(x, () => calc(x).rawValue, y, 1e-7)
for (const x of ['1÷0', '0÷0', 'tan(90)', 'tan(-270)', '70!', '10^100', 'log(0)', '2+'])
  check(x, () => calc(x).isError, true)
check('small', () => calc('10^(-15)').rawValue, 1e-15, 1e-28)
check('radians', () => calc('tan(π/2)', 'RAD').isError, true)
check('units', () => calc('5 cm to inch').rawValue.toNumber('inch'), 5 / 2.54)
check('exact', () => calc('1/3').exactText, '1/3')
suite('Complex')
for (const [x, a, c] of [
  ['(1+i)^4+(1-i)^2', -4, -2],
  ['2∠45', Math.SQRT2, Math.SQRT2],
  ['conj(2+3i)', 2, -3],
  ['(3+4i)/(1-i)', -0.5, 3.5],
]) {
  const z = m.evaluateExpression(x, 'DEG', 'COMPLEX').rawValue
  check(x + ' re', () => z.re, a)
  check(x + ' im', () => z.im, c)
}
check('division', () => calc('i/0').isError, true)
suite('Base-N')
for (const [x, base, y] of [
  ['11+1', 'BIN', 4],
  ['d10+h10+b10+o10', 'DEC', 36],
  ['15×37', 'DEC', 555],
  ['1010 and 1100', 'BIN', 8],
  ['1010 xor 1100', 'BIN', 6],
  ['FFFFFFFF', 'HEX', -1],
  ['-7/2', 'DEC', -3],
])
  check(x, () => b.evaluateBaseNExpression(x, base), y)
for (const x of ['2', '1/0', '1.1'])
  check(x, () => assert.throws(() => b.evaluateBaseNExpression(x, 'BIN')), undefined)
check('hex', () => b.formatBaseNCompact(555, 'HEX'), '22B')
suite('Matrix')
const mat = (cells) => ({ rows: cells.length, cols: cells[0].length, cells })
const bank = {
  MatA: mat([
    ['2', '1'],
    ['1', '1'],
  ]),
  MatB: mat([
    ['2', '-1'],
    ['-1', '2'],
  ]),
  MatC: mat([
    ['1+i', '2'],
    ['0', '1-i'],
  ]),
}
const matrix = (x) => v.evaluateMatrixExpression(x, bank, null, 'DEG').raw
const real = (x) => matrix(x).map((row) => row.map((z) => z.re))
check('multiply', () => real('MatA×MatB'), [
  [3, 0],
  [1, 1],
])
check('inverse', () => real('MatA⁻¹'), [
  [1, -1],
  [-1, 2],
])
check('det', () => matrix('det(MatB)').re, 3)
check('transpose', () => real('Trn(MatA×MatB)'), [
  [3, 1],
  [0, 1],
])
check('identity', () => real('Identity(2)'), [
  [1, 0],
  [0, 1],
])
suite('Complex Matrix')
check('det', () => matrix('det(MatC)').re, 2)
check('adjoint', () => matrix('CTrn(MatC)')[0][0].im, -1)
check('square', () => matrix('MatC²')[0][0].im, 2)
check('inverse', () => matrix('MatC⁻¹')[0][0].im, -0.5)
suite('Vector')
const vec = (...cells) => ({ dim: cells.length, cells: cells.map(String) })
const vectors = { VctA: vec(1, 2), VctB: vec(3, 4), VctC: vec(2, -1, 2), VctD: vec(1, 0, 0) }
const vector = (x) => v.evaluateVectorExpression(x, vectors, null, 'DEG').raw
for (const [x, y] of [
  ['VctA+VctB', [4, 6]],
  ['Dot(VctA,VctB)', 11],
  ['Abs(VctC)', 3],
  ['Angle(VctA,VctB)', 10.3048464688],
  ['Cross(VctC,VctD)', [0, 2, 1]],
  ['UnitV(VctB)', [0.6, 0.8]],
])
  check(x, () => vector(x), y)
check('dimension', () => assert.throws(() => vector('VctA+VctC')), undefined)
suite('Equation')
check(
  'linear',
  () =>
    s.solveLinearSystem(
      [
        [1, 2],
        [2, 3],
      ],
      [3, 4],
    ),
  ['-1', '2'],
)
check(
  'singular',
  () =>
    assert.throws(() =>
      s.solveLinearSystem(
        [
          [1, 2],
          [2, 4],
        ],
        [3, 6],
      ),
    ),
  undefined,
)
const roots = (c) =>
  s
    .solvePolynomial(c, 'DEG')
    .map((r) => Number(r.rect))
    .sort((a, b) => a - b)
check('quadratic', () => roots([1, 2, -2])[1], Math.sqrt(3) - 1, 1e-7)
check('imaginary', () => s.solvePolynomial([1, 0, 1], 'DEG').every((r) => r.isComplex), true)
check('cubic', () => roots([1, -6, 11, -6]), [1, 2, 3])
check('quartic', () => roots([1, 0, -5, 0, 4]), [-2, -1, 1, 2])
check('repeated', () => roots([1, -4, 6, -4, 1]), [1, 1, 1, 1])
suite('Formulas')
const formulas = [{ id: '1', name: 'par', params: ['a', 'b'], body: 'a*b/(a+b)' }]
for (const [x, y] of [
  ['par(6,3)', 2],
  ['2×par(4,4)', 4],
  ['Σ(par(x,x),1,3)', 3],
])
  check(x, () => m.evaluateExpression(x, 'DEG', 'CALCULATE', {}, formulas).rawValue, y)
suite('Statistics')
const stats = d.compute1VarStats([1, 2, 3, 2, 1].map((freq, i) => ({ x: i + 1, freq })))
for (const [k, y] of Object.entries({ mean: 3, n: 9, sumX: 27, popVar: 4 / 3, sampVar: 1.5, q1: 2, q3: 4 }))
  check(k, () => stats[k], y)
const reg = d.computeRegression(
  [3150, 7310, 8800, 9310].map((y, i) => ({ x: 20 + i * 90, y })),
  'LOG',
)
for (const [k, y] of Object.entries({ a: -3857.984, b: 2357.532, r: 0.998 }))
  check(k, () => reg[k], y, 0.0005)
check('estimate', () => d.estimateYHat(reg, 160), 8106.898, 0.0005)
suite('Distribution')
check('density', () => d.normalPD(36, 35, 2), 0.1760326634)
check('central', () => d.normalCD(-1, 1, 0, 1), 0.682689492137)
check('inverse', () => d.invNormalCD(0.975, 0, 1), 1.959963985, 1e-8)
for (let k = 10; k <= 13; k++)
  check(
    'binomial ' + k,
    () => d.binomialPD(k, 15, 0.6),
    [3003, 1365, 455, 105][k - 10] * 0.6 ** k * 0.4 ** (15 - k),
  )
check('binomial CD', () => d.binomialCD(2, 4, 0.5), 0.6875)
check('poisson', () => d.poissonPD(2, 3), 4.5 * Math.exp(-3))
check('poisson CD', () => d.poissonCD(2, 3), 8.5 * Math.exp(-3))
suite('Spreadsheet')
const grid = Array.from({ length: 45 }, () => Array(5).fill(''))
grid[0] = ['35', '=Sum(A1:A3)', '=Mean(A1:A3)', '=Min(A1:A3)', '=Max(A1:A3)']
grid[1][0] = '42'
grid[2][0] = '=A2+7'
check('aggregates', () => d.evaluateSpreadsheet(grid)[0], [35, 126, 42, 35, 49])
check('absolute references', () => d.shiftFormulaReferences('=$A1+B$2+$C$3', 1, 1), '=$A2+C$2+$C$3')
grid[1][0] = '7'
check('recompute', () => d.evaluateSpreadsheet(grid)[0][1], 56)
grid[0][0] = '=A1'
check('cycle', () => typeof d.evaluateSpreadsheet(grid)[0][0], 'string')
suite('Table')
const range = (a, b, h) => p.buildRangeXList(String(a), String(b), String(h), 30)
const xs = range(-1, 1, 0.5).list
check('range', () => xs.map(Number), [-1, -0.5, 0, 0.5, 1])
for (const sign of [1, -1])
  check(
    'quadratic ' + sign,
    () =>
      xs.map((x) => m.evaluateExpression('x²+' + sign + '/2', 'DEG', 'CALCULATE', { x: Number(x) }).rawValue),
    [1, 0.25, 0, 0.25, 1].map((y) => y + sign / 2),
  )
check('limit', () => !!range(0, 30, 1).error, true)
check('zero step', () => !!range(0, 1, 0).error, true)
check('precision', () => range(1, 1.000000002, 1e-9).list[1], '1.000000001')
suite('Inequality')
for (const [c, op, y] of [
  [[1, 2, -3], '<', '(-3, 1)'],
  [[1, 0, 0], '>=', '(-∞, ∞)'],
  [[1, 0, 0], '<', '∅'],
  [[1, 0, 0], '<=', '{0}'],
  [[1, -1, 0, 0], '>=', '{0} ∪ [1, ∞)'],
  [[1, 0, -5, 0, 4], '<', '(-2, -1) ∪ (1, 2)'],
])
  check(c + op, () => d.solvePolyInequalityDetailed(c, op).interval, y)
suite('Ratio')
check('left', () => p.solveRatio('X_LEFT', '1', '2', '10').value, '5')
check('right', () => p.solveRatio('X_RIGHT', '2', '3', '8').value, '12')
for (const x of ['0', 'abc']) check(x, () => !!p.solveRatio('X_RIGHT', '1', x, '5').error, true)
suite('Graph')
const curve = (x, id = 'f') => g.compileGraphCurve(id, x, 'DEG', {}, formulas)
const view = { xMin: -4, xMax: 4, yMin: -5, yMax: 5 }
check('formula', () => curve('par(x,6)').evaluate(3), 2)
check('degrees', () => curve('sin(x)').evaluate(30), 0.5)
for (const unit of ['DEG','RAD']) {
  for (const expr of ['sin  x','cos x','sin(x)','cos(x)']) {
    const window = g.initialGraphView([expr], unit)
    const wave = g.compileGraphCurve('f', expr, unit, {}, formulas)
    const [samples] = g.sampleCurves([wave], window, 360, 192, 80)
    const fn = expr.startsWith('sin') ? Math.sin : Math.cos
    check(unit+' '+expr+' two periods', () => samples.ys.every((y,i) =>
      y !== null && y >= window.yMin && y <= window.yMax &&
      Math.abs(y - fn((i/80-.5)*4*Math.PI)) < 1e-9), true)
  }
}
check('coordinate', () => g.fromSvgX(g.toSvgX(1.2, view, 320), view, 320), 1.2)
const features = g.detectGraphFeatures([curve('x^2-2'), curve('1', 'g')], view)
for (const [kind, x] of [
  ['ROOT', Math.sqrt(2)],
  ['ROOT', -Math.sqrt(2)],
  ['INTERSECT', Math.sqrt(3)],
  ['EXTREMUM', 0],
])
  check(kind, () => features.some((f) => f.kind === kind && Math.abs(f.x - x) < 1e-5), true)
check('pole', () => g.detectGraphFeatures([curve('1/(x-.1)')], view).some((f) => f.kind === 'ROOT'), false)
suite('Math Box')
for (let i = 0; i < 6; i++) check('die ' + i, () => p.rollDie(() => i / 6), i + 1)
for (const x of [0, 0.499, 0.5, 0.999]) check('coin ' + x, () => p.tossCoin(() => x), x < 0.5 ? 'H' : 'T')
suite('Manual pp. 14–16 and numeric limits')
check('log base first', () => calc('log(2,16)').rawValue, 4)
check('ln integral', () => calc('∫(ln(x),1,e)').rawValue, 1)
check('derivative', () => calc('d/dx(sin(x),π/2)', 'RAD').rawValue, 0, 1e-12)
check('sum', () => calc('Σ(x+1,1,5)').rawValue, 20)
check('long sum', () => calc('Σ(1,1,10002)').rawValue, 10002)
for (const x of [
  'Σ(x,2,1)',
  'Σ(x,1.5,5)',
  'Σ(x,1,10^10)',
  'log(1,16)',
  'Rec(-1,30)',
  'tan(π/2)×0/0',
  '(-1)!',
  '1.5!',
])
  check(x, () => calc(x).isError, true)
for (const [x, a, b] of [
  ['Pol(√(2),√(2))', 2, 45],
  ['Rec(√(2),45)', 1, 1],
  ['Pol(-1,0)', 1, 180],
  ['Rec(1,90)', 0, 1],
]) {
  check(x + ' first', () => calc(x).coordinates.x, a)
  check(x + ' second', () => calc(x).coordinates.y, b)
}
check('RAD polar', () => calc('Pol(0,1)', 'RAD').coordinates.y, Math.PI / 2)
check('tiny display', () => calc('10^(-15)').primaryText, '1e-15')
check('underflow', () => calc('10^(-100)').rawValue, 0, 0)
check('last factorial', () => calc('69!').isError, false)
check('arg', () => calc('Arg(1+i)').rawValue, 45)
check('abs', () => calc('Abs(1+i)').rawValue, Math.SQRT2)
check('phasor', () => calc('2∠90').rawValue.re, 0, 0)
suite('Base-N limits')
for (const x of ['2147483647+1', '-2147483648-1', '65536×65536', '-2147483648/-1'])
  check(x, () => assert.throws(() => b.evaluateBaseNExpression(x, 'DEC')), undefined)
check('minimum', () => b.evaluateBaseNExpression('-2147483648', 'DEC'), -2147483648)
check('complement', () => b.evaluateBaseNExpression('Not(1010)', 'BIN'), -11)
check('octal', () => b.evaluateBaseNExpression('37777777777', 'OCT'), -1)
suite('Matrix and vector inputs')
bank.MatD = mat([
  ['1', '2', '3'],
  ['4', '5', '6'],
])
check('rectangular transpose', () => real('Trn(MatD)'), [
  [1, 4],
  [2, 5],
  [3, 6],
])
check('abs', () => real('Abs(MatB)'), [
  [2, 1],
  [1, 2],
])
check('dimension', () => assert.throws(() => matrix('MatD×MatA')), undefined)
check('zero determinant', () => matrix('det(MatA-MatA)').re, 0)
check('degree entry', () => v.parseRealCell('sin(30)', 'DEG'), 0.5)
check('imaginary cell', () => s.parseCellToComplex('3+j4', 'DEG').im, 4)
check('phasor cell', () => s.parseCellToComplex('10∠-30', 'DEG').im, -5)
check('invalid cell', () => assert.throws(() => v.parseRealCell('1/0', 'RAD')), undefined)
check('vector unit zero', () => assert.throws(() => vector('UnitV(VctA-VctA)')), undefined)
suite('Statistics and regression')
check('large frequency', () => d.compute1VarStats([{ x: 1, freq: 6000 }]).n, 6000)
check(
  'large offset',
  () =>
    d.compute1VarStats([
      { x: 1e9, freq: 1 },
      { x: 1e9 + 2, freq: 1 },
    ]).popVar,
  1,
)
check(
  'two variables',
  () =>
    d.compute2VarStats([
      { x: 1e9, y: 4 },
      { x: 1e9 + 2, y: 6 },
    ]).popVarX,
  1,
)
for (const [model, fn] of [
  ['LINEAR', (x) => 3 * x + 1],
  ['QUAD', (x) => x * x + 2 * x + 1],
  ['EXP', (x) => 2 * Math.exp(x)],
  ['AB_EXP', (x) => 3 * 2 ** x],
  ['PWR', (x) => 4 * x ** 2],
  ['INV', (x) => 2 + 3 / x],
]) {
  const fit = d.computeRegression(
    [1, 2, 3, 4].map((x) => ({ x, y: fn(x) })),
    model,
  )
  check(model, () => d.estimateYHat(fit, 5), fn(5), 1e-7)
}
check(
  'large offset fit',
  () =>
    d.computeRegression(
      [1, 2, 3].map((x) => ({ x: x + 1e9, y: 3 * x + 1 })),
      'LINEAR',
    ).b,
  3,
)
check('rare binomial', () => d.binomialPD(0, 1000, 0.001), 0.999 ** 1000)
check('binomial p=1', () => d.binomialCD(3, 4, 1), 0)
check('inverse lower', () => d.invNormalCD(0.001, 0, 1), -3.090232306, 1e-8)
check('inverse upper', () => d.invNormalCD(0.999, 0, 1), 3.090232306, 1e-8)
suite('Spreadsheet manual p. 36')
const cells = Array.from({ length: 45 }, () => Array(5).fill(''))
for (let i = 0; i < 3; i++) cells[i][0] = String(35 + 7 * i)
const filled = d.fillSpreadsheetFormula(cells, '=2A1-3', 'B1:B3').grid
check(
  'fill formula',
  () =>
    d
      .evaluateSpreadsheet(filled)
      .slice(0, 3)
      .map((r) => r[1]),
  [67, 81, 95],
)
check(
  'fill value',
  () =>
    d
      .fillSpreadsheetValue(filled, 'B1×3', 'C1:C3')
      .grid.slice(0, 3)
      .map((r) => Number(r[2])),
  [201, 243, 285],
)
check('invalid range', () => d.parseSheetRange('A1:A46'), null)
suite('Additional roots and scales')
check('quadratic scaled', () => d.solvePolyInequalityDetailed([1e-15, 0, -1e-15], '<').interval, '(-1, 1)')
check('cubic repeated', () => roots([1, -3, 3, -1]), [1, 1, 1])
check(
  'four variables',
  () =>
    s.solveLinearSystem(
      [
        [1, 0, 0, 0],
        [0, 2, 0, 0],
        [0, 0, 3, 0],
        [0, 0, 0, 4],
      ],
      [1, 4, 9, 16],
    ),
  ['1', '2', '3', '4'],
)
check(
  'boundary root',
  () => g.detectGraphFeatures([curve('x-4')], view).some((f) => f.kind === 'ROOT' && f.x === 4),
  true,
)
check(
  'tangent pole',
  () =>
    g.detectGraphFeatures([curve('tan(x)')], { ...view, xMin: 83, xMax: 100 }).some((f) => f.kind === 'ROOT'),
  false,
)
suite('Error propagation and precision')
check('aggregate cycle', () => d.evaluateSpreadsheet([['=Sum(A1:A2)'], ['1']])[0][0], '#CYCLE')
check('error reference', () => d.evaluateSpreadsheet([['=1/0', '=A1+1']])[0][1], '#ERR')
check(
  'error range',
  () =>
    d.evaluateSpreadsheet([
      ['=1/0', '=Sum(A1:A2)'],
      ['1', ''],
    ])[0][1],
  '#ERR',
)
check('small quadratic root', () => roots([1, -1e12, 1])[0], 1e-12, 1e-22)
check(
  'tangent root',
  () =>
    g
      .detectGraphFeatures([curve('(x-.123)^2')], view)
      .some((f) => f.kind === 'ROOT' && Math.abs(f.x - 0.123) < 1e-7),
  true,
)

await server.close()
console.log({ passed, failed })
process.exitCode = failed ? 1 : 0
