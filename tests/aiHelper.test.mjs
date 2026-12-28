import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import * as ai from '../src/lib/aiHelper.ts';

// The test process uses ephemeral storage and never contacts Google.
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (name) => store.get(name) ?? null,
    setItem: (name, value) => store.set(name, value),
    removeItem: (name) => store.delete(name),
  },
});
let request;
let reply;
globalThis.fetch = async (url, options) => {
  request = { url, ...options, body: JSON.parse(options.body) };
  return reply();
};
const answer = (data) => {
  reply = () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }] });
};
const ask = () => ai.askGeminiJson('system', 'question');

test('optional configuration, default and custom models, clearing', async () => {
  assert.equal(ai.hasAiConfigured(), false);
  assert.equal(ai.getGeminiModel(), 'gemini-3.5-flash-lite');
  await assert.rejects(ask, { code: 'NO_API_KEY' });
  assert.equal(request, undefined);
  const key = randomUUID();
  ai.setGeminiApiKey(' ' + key + ' ');
  assert.equal(store.get('calclab_gemini_api_key'), key);
  assert.equal(ai.hasAiConfigured(), true);
  ai.setGeminiModel('custom-id');
  assert.equal(store.get('calclab_gemini_model'), 'custom-id');
  ai.clearGeminiApiKey();
  assert.equal(ai.hasAiConfigured(), false);
  assert.equal(ai.getGeminiModel(), 'custom-id');
  ai.setGeminiModel(' ');
  assert.equal(ai.getGeminiModel(), 'gemini-3.5-flash-lite');
});

test('key test uses supplied key without changing saved credentials', async () => {
  const key = randomUUID();
  ai.setGeminiModel('gemini-3.6-flash');
  answer({ ok: true });
  assert.equal(await ai.testGeminiApiKey(key), true);
  assert.equal(ai.hasAiConfigured(), false);
  assert.equal(
    request.url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent',
  );
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['x-goog-api-key'], key);
  assert.equal(request.headers['Content-Type'], 'application/json');
  assert.equal(request.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(JSON.stringify(request.body).includes(key), false);
  answer({ ok: false });
  assert.equal(await ai.testGeminiApiKey(key), false);
});

test('structured response and prompt separation', async () => {
  ai.setGeminiApiKey(randomUUID());
  answer({ result: 3 });
  assert.deepEqual(await ask(), { result: 3 });
  assert.equal(request.body.systemInstruction.parts[0].text, 'system');
  assert.equal(request.body.contents[0].parts[0].text, 'question');
});

test('friendly errors do not echo provider diagnostics', async () => {
  const key = randomUUID();
  ai.setGeminiApiKey(key);
  for (const [status, pattern] of [
    [400, /rejected/],
    [401, /rejected/],
    [403, /rejected/],
    [429, /limit/],
    [404, /model/],
    [503, /unavailable/],
  ]) {
    reply = () => new Response('API_KEY_INVALID ' + key, { status });
    await assert.rejects(ask, (e) => pattern.test(e.message) && !e.message.includes(key));
  }
  reply = () => new Response('');
  await assert.rejects(ask, /empty/);
  reply = () => Response.json({ candidates: [] });
  await assert.rejects(ask, /empty/);
  reply = () => Response.json({ candidates: [{ content: { parts: [{ text: '{' }] } }] });
  await assert.rejects(ask, /unreadable/);
  reply = () => {
    throw new TypeError();
  };
  await assert.rejects(ask, /internet/);
});

test('temporary Gemini failures retry once and respect cancellation, rate limits and long waits', async () => {
  let attempts = 0;
  const unavailable = () => new Response('', { status: 503, headers: { 'Retry-After': '0' } });
  reply = () =>
    ++attempts === 1
      ? unavailable()
      : Response.json({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] });
  assert.equal(await ai.testGeminiApiKey(randomUUID()), true);
  assert.equal(attempts, 2);
  for (const [status, wait, limit] of [
    [503, '0', 2],
    [503, '60', 1],
    [429, '0', 1],
  ]) {
    attempts = 0;
    reply = () => {
      attempts++;
      return new Response('', { status, headers: { 'Retry-After': wait } });
    };
    await assert.rejects(ai.testGeminiApiKey(randomUUID()));
    assert.equal(attempts, limit);
  }
  const abort = new AbortController();
  attempts = 0;
  reply = () => {
    attempts++;
    setTimeout(() => abort.abort(), 10);
    return new Response('', { status: 503 });
  };
  await assert.rejects(ai.testGeminiApiKey(randomUUID(), undefined, abort.signal));
  assert.equal(attempts, 1);
});

test('formula schema and response validation', async () => {
  ai.setGeminiApiKey(randomUUID());
  const formula = {
    name: 'Area',
    latex: 'A=s^2',
    expression: 's^2',
    variables: [{ symbol: 's', label: 'Side', defaultUnit: 'm' }],
  };
  answer(formula);
  assert.deepEqual(await ai.findSmartFormula('square area'), formula);
  assert.equal(request.body.generationConfig.responseJsonSchema.additionalProperties, false);
  for (const invalid of [
    { ...formula, extra: 1 },
    { ...formula, variables: [{}] },
    { ...formula, note: 1 },
    {},
  ]) {
    answer(invalid);
    await assert.rejects(() => ai.findSmartFormula('square area'), /complete formula/);
  }
});

test('circuit summary sends only polar data and rejects incomplete responses', async () => {
  ai.setGeminiApiKey(randomUUID());
  const points = [{ label: 'x₁', magnitude: 5, angleDeg: 30 }];
  const summary = {
    circuitType: 'Unknown circuit',
    phaseRelation: '30° from real axis',
    takeaway: 'No voltage reference.',
  };
  answer(summary);
  assert.deepEqual(await ai.getPhasorSummary(points, 'Solution x'), summary);
  assert.deepEqual(JSON.parse(request.body.contents[0].parts[0].text), {
    phasors: points,
    context: 'Solution x',
  });
  answer({ ...summary, circuitType: 'RL load', powerFactor: '0.8 leading' });
  const v = { label: 'V', magnitude: 120, angleDeg: 0 };
  const i = { label: 'I', magnitude: 5, angleDeg: -60 };
  const lag = await ai.getPhasorSummary([v, i]);
  assert.equal(lag.circuitType, 'Voltage and current');
  assert.equal(lag.phaseRelation, 'Current lags voltage by 60°');
  assert.equal(lag.powerFactor, 'PF ≈ 0.500 lagging');
  const lead = await ai.getPhasorSummary([i, { ...v, angleDeg: 240 }]);
  assert.equal(lead.powerFactor, 'PF ≈ 0.500 leading');
  assert.equal((await ai.getPhasorSummary([v, { ...i, magnitude: 0 }])).powerFactor, undefined);
  assert.deepEqual(await ai.getPhasorSummary(points), summary);
  answer({ ...summary, powerFactor: 0.8 });
  await assert.rejects(ai.getPhasorSummary(points), /incomplete/);
  ai.clearGeminiApiKey();
});

test('image transcription sends inline bytes, validates math and handles equations', async () => {
  ai.setGeminiApiKey(randomUUID());
  answer({ expression: 'sqrt(9)+2' });
  assert.equal((await ai.extractExpressionFromImage('YQ==', 'image/png')).expression, 'sqrt(9)+2');
  assert.deepEqual(request.body.contents[0].parts[1], {
    inlineData: { mimeType: 'image/png', data: 'YQ==' },
  });
  assert.equal(request.body.generationConfig.responseMimeType, 'application/json');
  answer({ expression: '2*x=8' });
  assert.equal((await ai.extractExpressionFromImage('YQ==', 'image/jpeg')).expression, '(2*x)-(8)');
  const system = 'lusolve([[1,1],[1,-1]],[5,1])';
  answer({ expression: system });
  const { expression } = await ai.extractExpressionFromImage('YQ==', 'image/jpeg');
  const { evaluateExpression } = await import('../src/engine/mathEngine.ts');
  const result = evaluateExpression(expression, 'DEG', 'CALCULATE');
  assert.equal(result.primaryText, '[[3], [2]]');
  for (const [input, expected] of [
    ['12 + 30 =', '12 + 30'],
    ['12 + 30 = 42', '12 + 30'],
    ['sin(pi/2)', 'sin(pi/2)'],
    ['lusolve( [[1, 1], [1, -1]], [5, 1] )', system],
  ]) {
    answer({ expression: input });
    assert.equal((await ai.extractExpressionFromImage('YQ==', 'image/jpeg')).expression, expected);
  }
  for (const expression of ['No readable math', 'answer', 'x=2;3', 'lusolve([[1,2]],[3])', 'import(1)', '']) {
    answer({ expression });
    await assert.rejects(ai.extractExpressionFromImage('YQ==', 'image/jpeg'));
  }
  ai.clearGeminiApiKey();
});

import { compileNumericEvaluator, evaluateExpression, math } from '../src/engine/mathEngine.ts';
import { evaluateBaseNExpression, formatBaseNCompact } from '../src/engine/baseNEngine.ts';

async function scan(kind, parts, unit = 'unspecified') {
  ai.setGeminiApiKey(randomUUID());
  answer({ kind, parts, unit });
  return (await ai.extractExpressionFromImage('YQ==', 'image/png')).scan;
}

test('camera transcriptions evaluate locally with angle and calculus context', async () => {
  for (const [kind, parts, expected, unit] of [
    ['calculate', ['159*136'], 21624],
    ['calculate', ['(15+7)/(3^2-5)'], 5.5],
    ['calculate', ['sqrt(144)+cbrt(27)'], 15],
    ['calculate', ['sin(30)+cos(60)+tan(45)'], 2, 'DEG'],
    ['calculate', ['sin 30 + cos 60 + tan 45'], 2, 'DEG'],
    ['calculate', ['log10(1000)+ln(e^2)'], 5],
    ['calculate', ['log_10(1000)+ln(e^2)'], 5],
    ['calculate', ['(3.6*10^-5)/(1.2*10^-3)'], 0.03],
    ['calculate', ['1/(2*pi*50*(10*10^-6))'], 1000 / Math.PI],
    ['integral', ['x^3', '0', '2'], 4],
    ['integral', ['sin(x)', '0', 'pi'], 2],
    ['derivative', ['x^3+2*x', '3'], 29],
    ['complex', ['(4+8i)*(8-2i)'], math.complex(48, 56)],
    ['complex', ['(3+4i)/(2-i)'], math.complex(0.4, 2.2)],
    [
      'complex',
      ['phasor(12,30)+phasor(8,-45)'],
      math.complex(6 * Math.sqrt(3) + 4 * Math.sqrt(2), 6 - 4 * Math.sqrt(2)),
      'DEG',
    ],
  ]) {
    const s = await scan(kind, parts, unit);
    assert.equal(s.mode, kind === 'complex' ? 'COMPLEX' : 'CALCULATE');
    const result = evaluateExpression(s.expression, s.unit ?? 'DEG', s.mode);
    assert.ok(math.abs(math.subtract(result.rawValue, expected)) < 1e-10, s.expression);
  }
});

test('camera retains equation signs, graph slots, radix and drawn matrix orientation', async () => {
  assert.deepEqual((await scan('polynomial', ['2x^2-7x+3=0'])).coefficients, [2, -7, 3]);
  assert.deepEqual((await scan('system', ['2x+3y=13', '3x-2y=0'])).rows, [
    [2, 3, 13],
    [3, -2, 0],
  ]);
  await assert.rejects(scan('system', ['x*y=3', 'x+y=2']));
  const conversion = await scan('base', ['BIN', '1010010', 'HEX']);
  assert.deepEqual(conversion, {
    mode: 'BASE_N',
    expression: 'b1010010',
    base: 'HEX',
  });
  assert.equal(formatBaseNCompact(evaluateBaseNExpression(conversion.expression, conversion.base), conversion.base), '52');
  const curves = ['sin(x)', '3*sin(2*x)', 'e^(-x)', '2*x^3+2*x'];
  assert.deepEqual((await scan('graph', curves)).curves, curves);
  assert.deepEqual((await scan('graph', ['y=3*sin(2*x)+2*cos(x)'])).curves, ['3*sin(2*x)+2*cos(x)']);
  await assert.rejects(scan('graph', ['import(x)']));
  const row = await scan('matrix', ['[[1,3,6],[8,9,3],[2,3,4]]', '[[4,8,12]]']);
  assert.deepEqual(row.right, [[4, 8, 12]]);
  assert.deepEqual(math.multiply(row.left, math.transpose(row.right)), [[100], [140], [80]]);
  const column = await scan('matrix', ['[[1,2],[3,4]]', '[[5],[6]]']);
  assert.deepEqual(math.multiply(column.left, column.right), [[17], [39]]);
  await assert.rejects(scan('matrix', ['[[1,2]]', '[[1,2,3]]']));
});

test('scanned graph functions and symbolic derivatives agree with independent samples', async () => {
  const derivative = await scan('derivative', ['sin(x)*ln(x)']);
  assert.equal(derivative.mode, 'SYMBOLIC');
  const graph = await scan('graph', ['sin(x)', '3*sin(2*x)', 'e^(-x)', '2*x^3+2*x']);
  const combined = await scan('graph', ['y=3*sin(2*x)+2*cos(x)']);
  const curves = [...graph.curves, ...combined.curves, derivative.answer]
    .map(expr => compileNumericEvaluator(expr, graph.unit));
  for (const x of [0.25, 1, 1.75]) {
    const expected = [Math.sin(x), 3*Math.sin(2*x), Math.exp(-x), 2*x**3+2*x,
      3*Math.sin(2*x)+2*Math.cos(x), Math.cos(x)*Math.log(x)+Math.sin(x)/x];
    curves.forEach((fn, i) => assert.ok(Math.abs(fn(x) - expected[i]) < 1e-9));
  }
});

test('camera distinguishes symbolic calculus and rejects incorrect primitives', async () => {
  assert.equal((await scan('integral', ['x^3', 'x^4/4'])).integral, true);
  assert.equal((await scan('integral', ['x^3'])).answer, 'x^4/4');
  const recovered = await scan('integral', ['e^(-x)+x^2+ln(x)*x^3']);
  assert.equal(recovered.mode, 'SYMBOLIC');
  assert.ok(Math.abs(compileNumericEvaluator(recovered.answer, 'RAD')(1) - (1/3 - 1/16 - 1/Math.E)) < 1e-9);
  await assert.rejects(scan('integral', ['sin(x^2)']));
  assert.equal(
    (await scan('integral', ['e^(-x)+x^2+ln(x)*x^3', '-e^(-x)+x^3/3+x^4*ln(x)/4-x^4/16'])).mode,
    'SYMBOLIC',
  );
  await assert.rejects(scan('integral', ['x^3', 'x^4']));
});
