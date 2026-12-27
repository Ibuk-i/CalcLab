import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { phaseArc, polar } from '../src/lib/phasors.ts';

test('polar quadrants and shortest signed phase across ±180°', () => {
  assert.deepEqual(polar({ real: 0, imag: -3 }), { magnitude: 3, angleDeg: -90 });
  assert.equal(polar({ real: 3, imag: 4 }).magnitude, 5);
  const a = { magnitude: 1, angleDeg: 170 },
    b = { magnitude: 1, angleDeg: -170 };
  assert.equal(phaseArc([a, b]).delta, 20);
  assert.equal(phaseArc([b, a]).delta, -20);
  assert.equal(phaseArc([a, b, b]).delta, 170);
  assert.equal(phaseArc([a, polar({ real: 0, imag: 0 })]), null);
});

test('offline plot renders overlapping vectors, zero and optional arcs without fetching', async () => {
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const original = globalThis.fetch;
  try {
    const { PhasorDiagram } = await server.ssrLoadModule('/src/components/PhasorDiagram.tsx');
    const { formatMatrixResult } = await server.ssrLoadModule('/src/engine/solvers.ts');
    const { math } = await server.ssrLoadModule('/src/engine/mathEngine.ts');
    const raw = math.lusolve(math.identity(2), math.matrix([[math.complex(3, 4)], [math.complex(3, 4)]]));
    const phasors = formatMatrixResult(raw, 'RAD').map(([{ real, imag }], i) => ({
      label: 'x' + i,
      real,
      imag,
    }));
    assert.equal(formatMatrixResult([[math.complex(1, 1e-13)]], 'DEG')[0][0].imag, 1e-13);
    let calls = 0;
    globalThis.fetch = () => {
      calls++;
      throw Error('offline');
    };
    const render = (props) => renderToStaticMarkup(createElement(PhasorDiagram, props));
    const html = render({ phasors });
    assert.match(html, /x0: 5 ∠ 53.1301°/);
    assert.match(html, /x1: 5 ∠ 53.1301°/);
    assert.match(html, /φ .* = 0°/);
    assert.doesNotMatch(render({ phasors, showAngleArc: false }), /φ|stroke-dasharray/);
    const zero = render({ phasors: [{ label: 'z', real: 0, imag: 0 }] });
    assert.match(zero, /∠ undefined/);
    assert.doesNotMatch(zero, /NaN|Infinity/);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
    await server.close();
  }
});
