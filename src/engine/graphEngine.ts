import { compileNumericEvaluator, evaluateExpression, formatNum, splitTopLevelArgs } from './mathEngine';
import type { AngleUnit, CustomFormula, VariableScope } from './types';

export interface GraphView {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const DEFAULT_GRAPH_VIEW: GraphView = { xMin: -6, xMax: 6, yMin: -6, yMax: 6 };

export function graphSyntax(expr: string) {
  return expr.replace(/^\s*(?:y|[fgh]\(x\))\s*=\s*/i, '')
    .replace(/\b(sin|cos|tan)\s*x\b/gi, (_, fn: string) => fn.toLowerCase() + '(x)');
}

export function initialGraphView(expressions: string[], unit: AngleUnit): GraphView {
  const wave = expressions.some(expr => /^\s*[-−+]?(?:sin|cos)\s*\(\s*x\s*\)?\s*$/.test(graphSyntax(expr)));
  if (!wave) return DEFAULT_GRAPH_VIEW;
  const span = unit === 'DEG' ? 360 : 2 * Math.PI;
  return { xMin: -span, xMax: span, yMin: -1.5, yMax: 1.5 };
}

export type CurveKey = 'f' | 'g' | 'h' | 'k';

export interface GraphCurve {
  key: CurveKey;
  color: string;
  expr: string;
  evaluate: (x: number) => number | null;
}

export function calculusInput(expr: string) {
  const match = /^(∫|integral|d\/dx|deriv)\((.*)\)$/.exec(graphSyntax(expr).trim());
  if (!match) return null;
  const integral = ['∫', 'integral'].includes(match[1]);
  const [body, ...fields] = splitTopLevelArgs(match[2]);
  const count = integral ? 2 : 1;
  if (fields.length === count + 1 && fields[0] === 'x') fields.shift();
  if (!body || fields.length !== count) return null;
  let depth = 0;
  for (const ch of match[2]) {
    if (ch === '(') depth++;
    if (ch === ')' && --depth < 0) return null;
  }
  if (depth) return null;
  return { integral, body, fields, op: integral ? '∫' : 'd/dx' };
}

export function calculusPlot(input: NonNullable<ReturnType<typeof calculusInput>>, curve: GraphCurve,
  unit: AngleUnit, scope: VariableScope, formulas: CustomFormula[]) {
  const { integral, body, fields, op } = input;
  if (fields.some(s => !s || /\bx\b/.test(s))) return null;
  const evaluate = (s: string) => evaluateExpression(s, unit, 'CALCULATE', scope, formulas);
  const numbers = fields.map(s => evaluate(s).rawValue);
  if (!numbers.every((x): x is number => typeof x === 'number' && Number.isFinite(x))) return null;
  const [a, b = a] = numbers;
  const result = evaluate(op + '(' + [graphSyntax(body), ...fields].join(',') + ')');
  const value = result.rawValue;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const y = curve.evaluate(a);
  if (y === null) return null;
  const pad = integral && a !== b ? Math.abs(a-b)*0.4 : Math.max(1, Math.abs(a)*0.6);
  const xMin = Math.min(a,b)-pad, xMax = Math.max(a,b)+pad;
  const points = [];
  for (let i=0; i<=200; i++) {
    const x = integral ? a+(b-a)*i/200 : xMin+(xMax-xMin)*i/200;
    const height = curve.evaluate(x);
    if (height === null) {
      if (integral) return null;
      continue;
    }
    points.push({x, y:height});
  }
  // Reject corners where a symmetric difference would invent a tangent.
  if (!integral) {
    const step = 1e-6 * Math.max(1, Math.abs(a));
    const left = curve.evaluate(a-step), right = curve.evaluate(a+step);
    if (left === null || right === null || Math.abs(right+left-2*y) > step*0.001*Math.max(1,Math.abs(value))) return null;
  }
  const ys = points.map(p=>p.y);
  const min = Math.min(0,y,...ys), max = Math.max(0,y,...ys);
  const margin = (max-min || 1)*0.25;
  const view = {xMin,xMax,yMin:min-margin,yMax:max+margin};
  if (!Object.values(view).every(Number.isFinite) || xMin >= xMax) return null;
  return { a,b,y,value,points,view, answer: result.exactText || formatNum(value,9) };
}

export interface FeaturePoint {
  x: number;
  y: number;
  kind: 'ROOT' | 'YINT' | 'INTERSECT' | 'EXTREMUM';
  curve: CurveKey;
  other?: CurveKey;
  label: string;
}

export interface CurveSamples {
  key: CurveKey;
  color: string;
  xs: number[];
  ys: (number | null)[];
  path: string;
}

export interface TracePoint {
  curve: CurveKey;
  color: string;
  x: number;
  y: number;
}

export const CURVE_COLORS: Record<CurveKey, string> = {
  f: '#34d399',
  g: '#38bdf8',
  h: '#c084fc',
  k: '#fb923c',
};

export function toSvgX(x: number, view: GraphView, width: number): number {
  return ((x - view.xMin) / (view.xMax - view.xMin)) * width;
}

export function toSvgY(y: number, view: GraphView, height: number): number {
  return height - ((y - view.yMin) / (view.yMax - view.yMin)) * height;
}

export function fromSvgX(sx: number, view: GraphView, width: number): number {
  return view.xMin + (sx / width) * (view.xMax - view.xMin);
}

export function fromSvgY(sy: number, view: GraphView, height: number): number {
  return view.yMin + (1 - sy / height) * (view.yMax - view.yMin);
}

/** Human-friendly grid step (1, 2, 5 × 10^n) for a given axis span. */
export function niceStep(span: number, targetTicks = 8): number {
  const raw = span / targetTicks;
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

/** Pan view by SVG pixel delta (dragging right shifts the window left). */
export function panView(
  view: GraphView,
  dxSvg: number,
  dySvg: number,
  width: number,
  height: number
): GraphView {
  const dx = (dxSvg / width) * (view.xMax - view.xMin);
  const dy = (dySvg / height) * (view.yMax - view.yMin);
  return {
    xMin: view.xMin - dx,
    xMax: view.xMax - dx,
    yMin: view.yMin + dy,
    yMax: view.yMax + dy,
  };
}

/** Zoom around a fixed math anchor point; factor < 1 zooms in. */
export function zoomView(view: GraphView, anchorX: number, anchorY: number, factor: number): GraphView {
  const xSpan = view.xMax - view.xMin;
  const ySpan = view.yMax - view.yMin;
  const f = Math.min(5, Math.max(0.2, factor));
  const nxSpan = Math.min(1e6, Math.max(1e-4, xSpan * f));
  const nySpan = Math.min(1e6, Math.max(1e-4, ySpan * f));
  const ax = (anchorX - view.xMin) / xSpan;
  const ay = (anchorY - view.yMin) / ySpan;
  return {
    xMin: anchorX - ax * nxSpan,
    xMax: anchorX + (1 - ax) * nxSpan,
    yMin: anchorY - ay * nySpan,
    yMax: anchorY + (1 - ay) * nySpan,
  };
}

export function compileGraphCurve(
  key: CurveKey,
  expr: string,
  angleUnit: AngleUnit,
  scope: VariableScope = {},
  formulas: CustomFormula[] = []
): GraphCurve | null {
  if (!expr.trim()) return null;
  const evaluate = compileNumericEvaluator(graphSyntax(expr), angleUnit, scope, formulas);
  if (!evaluate) return null;
  return { key, color: CURVE_COLORS[key], expr, evaluate };
}

/** Sample curves over the visible x range and build SVG polyline paths. */
export function sampleCurves(
  curves: GraphCurve[],
  view: GraphView,
  width: number,
  height: number,
  sampleCount = 420
): CurveSamples[] {
  const N = Math.max(60, Math.min(900, sampleCount));
  const xSpan = view.xMax - view.xMin;
  const ySpan = view.yMax - view.yMin;
  const xs = Array.from({ length: N + 1 }, (_, i) => view.xMin + (i / N) * xSpan);

  return curves.map((curve) => {
    const ys = xs.map((x) => curve.evaluate(x));
    let path = '';
    let penDown = false;
    let prevY: number | null = null;
    for (let i = 0; i <= N; i++) {
      const y = ys[i];
      if (
        y === null ||
        !Number.isFinite(y) ||
        y < view.yMin - ySpan * 4 ||
        y > view.yMax + ySpan * 4 ||
        (penDown && prevY !== null && Math.abs(y - prevY) > ySpan * 3)
      ) {
        penDown = false;
        prevY = null;
        continue;
      }
      const sx = toSvgX(xs[i], view, width).toFixed(1);
      const sy = toSvgY(y, view, height).toFixed(1);
      path += `${penDown ? 'L' : 'M'}${sx},${sy} `;
      penDown = true;
      prevY = y;
    }
    return { key: curve.key, color: curve.color, xs, ys, path };
  });
}

function bisect(f: (x: number) => number | null, a: number, b: number): number | null {
  let lo = a;
  let hi = b;
  let fLo = f(lo);
  let fHi = f(hi);
  if (fLo === null || fHi === null || fLo * fHi > 0) return null;
  if (fLo === 0) return lo;
  if (fHi === 0) return hi;
  const scale = Math.max(Math.abs(fLo), Math.abs(fHi));
  for (let i = 0; i < 52; i++) {
    const mid = (lo + hi) / 2;
    const fMid = f(mid);
    if (fMid === null) return null;
    if (Math.abs(fMid) <= scale * 1e-12) return mid;
    if (mid === lo || mid === hi) break;
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  // A sign change at a pole or jump need not contain a zero.
  if (Math.min(Math.abs(fLo), Math.abs(fHi)) > scale * 1e-7) return null;
  return Math.abs(fLo) < Math.abs(fHi) ? lo : hi;
}

function inView(x: number, y: number, view: GraphView): boolean {
  const tx = (view.xMax - view.xMin) * 1e-6;
  const ty = (view.yMax - view.yMin) * 1e-6;
  return (
    x >= view.xMin - tx &&
    x <= view.xMax + tx &&
    y >= view.yMin - ty &&
    y <= view.yMax + ty
  );
}

/**
 * Detect roots (y=0), y-intercepts (x=0), pairwise intersections, and extrema
 * within the visible viewport. Root/intersection x-values are bisection-refined.
 */
export function detectGraphFeatures(
  curves: GraphCurve[],
  view: GraphView,
  sampleCount = 420
): FeaturePoint[] {
  const sampled = sampleCurves(curves, view, 340, 200, sampleCount);
  const yints: FeaturePoint[] = [];
  const roots: FeaturePoint[] = [];
  const intersections: FeaturePoint[] = [];
  const extrema: FeaturePoint[] = [];
  const N = sampled[0] ? sampled[0].xs.length - 1 : 0;
  const dedupeX = (list: FeaturePoint[], x: number) =>
    list.some((p) => Math.abs(p.x - x) < (view.xMax - view.xMin) * 1e-4);

  for (const s of sampled) {
    const curve = curves.find((c) => c.key === s.key)!;
    const { xs, ys } = s;

    if (view.xMin <= 0 && view.xMax >= 0) {
      const y0 = curve.evaluate(0);
      if (y0 !== null && inView(0, y0, view)) {
        yints.push({
          x: 0,
          y: y0,
          kind: 'YINT',
          curve: s.key,
          label: `${s.key}: y-int (0, ${formatNum(y0, 5)})`,
        });
      }
    }

    for (let i = 1; i <= N && roots.filter((p) => p.curve === s.key).length < 6; i++) {
      const yPrev = ys[i - 1];
      const yCurr = ys[i];
      if (yPrev === null || yCurr === null || (yPrev === 0 && yCurr === 0)) continue;
      let xr: number | null = null;
      if (yPrev === 0) xr = xs[i - 1];
      else if (yCurr === 0) xr = xs[i];
      else if (yPrev * yCurr < 0) xr = bisect(curve.evaluate, xs[i - 1], xs[i]);
      if (xr !== null && inView(xr, 0, view) && !dedupeX(roots.filter((p) => p.curve === s.key), xr)) {
        roots.push({
          x: xr,
          y: 0,
          kind: 'ROOT',
          curve: s.key,
          label: `${s.key}: Root (${formatNum(xr, 5)}, 0)`,
        });
      }
    }

    const dx = xs[1] - xs[0];
    for (let i = 1; i < N && extrema.filter((p) => p.curve === s.key).length < 6; i++) {
      const yPrev = ys[i - 1];
      const yCurr = ys[i];
      const yNext = ys[i + 1];
      if (yPrev === null || yCurr === null || yNext === null) continue;
      const isMax = yCurr > yPrev && yCurr >= yNext;
      const isMin = yCurr < yPrev && yCurr <= yNext;
      if (!isMax && !isMin) continue;
      const denom = yPrev - 2 * yCurr + yNext;
      const offset = denom !== 0 ? (0.5 * (yPrev - yNext)) / denom : 0;
      const vertex = xs[i] + Math.max(-1, Math.min(1, offset)) * dx;
      const roundoff = Number.EPSILON * (view.xMax - view.xMin) * 8;
      const xv = Math.min(view.xMax, Math.max(view.xMin, Math.abs(vertex) < roundoff ? 0 : vertex));
      const yv = curve.evaluate(xv) ?? yCurr;
      if (!inView(xv, yv, view)) continue;
      // A tangent root may have no sign change between samples.
      if (inView(xv, 0, view) && Math.abs(yv) <= 1e-10 * Math.max(Math.abs(yPrev), Math.abs(yNext)) &&
          !dedupeX(roots.filter(p => p.curve === s.key), xv)) {
        roots.push({ x: xv, y: 0, kind: 'ROOT', curve: s.key,
          label: s.key + ': Root (' + formatNum(xv, 5) + ', 0)' });
      }
      const list = extrema.filter((p) => p.curve === s.key);
      if (dedupeX(list, xv)) continue;
      extrema.push({
        x: xv,
        y: yv,
        kind: 'EXTREMUM',
        curve: s.key,
        label: `${s.key}: ${isMax ? 'Max' : 'Min'} (${formatNum(xv, 5)}, ${formatNum(yv, 5)})`,
      });
    }
  }

  for (let a = 0; a < sampled.length; a++) {
    for (let b = a + 1; b < sampled.length; b++) {
      const sa = sampled[a];
      const sb = sampled[b];
      const ca = curves.find((c) => c.key === sa.key)!;
      const cb = curves.find((c) => c.key === sb.key)!;
      const diff = (x: number): number | null => {
        const ya = ca.evaluate(x);
        const yb = cb.evaluate(x);
        return ya === null || yb === null ? null : ya - yb;
      };
      for (let i = 1; i <= N; i++) {
        const dPrev = sa.ys[i - 1] !== null && sb.ys[i - 1] !== null ? sa.ys[i - 1]! - sb.ys[i - 1]! : null;
        const dCurr = sa.ys[i] !== null && sb.ys[i] !== null ? sa.ys[i]! - sb.ys[i]! : null;
        if (dPrev === null || dCurr === null) continue;
        if (dPrev === 0 && dCurr === 0) continue;
        let xi: number | null = null;
        if (dPrev === 0) xi = sa.xs[i - 1];
        else if (dCurr === 0) xi = sa.xs[i];
        else if (dPrev * dCurr < 0) xi = bisect(diff, sa.xs[i - 1], sa.xs[i]);
        // A quadratic contact between samples does not change sign.
        if (xi === null && i < N && Math.abs(dCurr) < Math.abs(dPrev)) {
          const next = diff(sa.xs[i + 1]);
          if (next !== null && Math.abs(dCurr) <= Math.abs(next)) {
            const offset = 0.5 * (dPrev - next) / (dPrev - 2 * dCurr + next);
            const candidate = sa.xs[i] + offset * (sa.xs[i] - sa.xs[i - 1]);
            const residual = diff(candidate);
            if (residual !== null && Math.abs(residual) <= 1e-10 * Math.max(Math.abs(dPrev), Math.abs(next))) {
              xi = candidate;
            }
          }
        }
        if (xi === null) continue;
        const yi = ca.evaluate(xi);
        if (yi === null || !inView(xi, yi, view)) continue;
        const pairName = `${sa.key}∩${sb.key}`;
        const list = intersections.filter((p) => p.curve === sa.key && p.other === sb.key);
        if (list.length >= 6 || dedupeX(list, xi)) continue;
        intersections.push({
          x: xi,
          y: yi,
          kind: 'INTERSECT',
          curve: sa.key,
          other: sb.key,
          label: `${pairName} (${formatNum(xi, 5)}, ${formatNum(yi, 5)})`,
        });
      }
    }
  }

  return [...yints, ...roots, ...intersections, ...extrema];
}

/** Snap a pointer hover/tap to the nearest visible curve at the given x. */
export function snapTrace(
  curves: GraphCurve[],
  x: number,
  svgY: number,
  view: GraphView,
  height: number
): TracePoint | null {
  let best: TracePoint | null = null;
  let bestDist = Infinity;
  for (const curve of curves) {
    const y = curve.evaluate(x);
    if (y === null || !Number.isFinite(y)) continue;
    const dist = Math.abs(toSvgY(y, view, height) - svgY);
    if (dist < bestDist) {
      bestDist = dist;
      best = { curve: curve.key, color: curve.color, x, y };
    }
  }
  return best;
}
