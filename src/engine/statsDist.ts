import { formatNum, math, normalizeOperators } from './mathEngine';
import { solvePolynomial } from './solvers';

/* -------------------------------------------------------------------------- */
/*                                 Statistics                                 */
/* -------------------------------------------------------------------------- */

export interface OneVarStats {
  n: number;
  mean: number;
  sumX: number;
  sumX2: number;
  popVar: number;
  popStd: number;
  sampVar: number;
  sampStd: number;
  min: number;
  q1: number;
  med: number;
  q3: number;
  max: number;
}

export interface TwoVarStats {
  n: number;
  meanX: number;
  meanY: number;
  sumX: number;
  sumX2: number;
  sumX3: number;
  sumX4: number;
  sumY: number;
  sumY2: number;
  sumXY: number;
  sumX2Y: number;
  popVarX: number;
  popStdX: number;
  sampVarX: number;
  sampStdX: number;
  popVarY: number;
  popStdY: number;
  sampVarY: number;
  sampStdY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function compute1VarStats(rows: { x: number; freq: number }[]): OneVarStats | null {
  const sorted = rows.filter(r => Number.isFinite(r.x) && Number.isFinite(r.freq) && r.freq > 0)
    .map(r => ({ x: r.x, freq: Math.round(r.freq) }))
    .filter(r => r.freq > 0)
    .sort((a, b) => a.x - b.x);
  const n = sorted.reduce((sum, r) => sum + r.freq, 0);
  if (!n) return null;
  const sumX = sorted.reduce((sum, r) => sum + r.freq * r.x, 0);
  const sumX2 = sorted.reduce((sum, r) => sum + r.freq * r.x ** 2, 0);
  const mean = sumX / n;
  const ss = sorted.reduce((sum, r) => sum + r.freq * (r.x - mean) ** 2, 0);
  const popVar = ss / n;
  const sampVar = n > 1 ? ss / (n - 1) : 0;
  // Look up order statistics without expanding or truncating frequencies.
  const at = (index: number) => {
    for (const r of sorted) {
      if (index < r.freq) return r.x;
      index -= r.freq;
    }
    return sorted[sorted.length - 1].x;
  };
  const median = (start: number, length: number) => {
    const mid = start + Math.floor(length / 2);
    return length % 2 ? at(mid) : (at(mid - 1) + at(mid)) / 2;
  };
  const half = Math.floor(n / 2);
  return {
    n,
    mean,
    sumX,
    sumX2,
    popVar,
    popStd: Math.sqrt(popVar),
    sampVar,
    sampStd: Math.sqrt(sampVar),
    min: at(0),
    q1: half ? median(0, half) : at(0),
    med: median(0, n),
    q3: half ? median(n - half, half) : at(0),
    max: at(n - 1),
  };
}

export function compute2VarStats(rows: { x: number; y: number; freq?: number }[]): TwoVarStats | null {
  let n = 0;
  let sumX = 0, sumX2 = 0, sumX3 = 0, sumX4 = 0;
  let sumY = 0, sumY2 = 0, sumXY = 0, sumX2Y = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (const r of rows) {
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y)) continue;
    const w = r.freq === undefined ? 1 : Math.max(0, r.freq);
    if (!Number.isFinite(w) || w <= 0) continue;
    const x = r.x;
    const y = r.y;
    const x2 = x * x;
    n += w;
    sumX += w * x;
    sumX2 += w * x2;
    sumX3 += w * x2 * x;
    sumX4 += w * x2 * x2;
    sumY += w * y;
    sumY2 += w * y * y;
    sumXY += w * x * y;
    sumX2Y += w * x2 * y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (n <= 0) return null;
  const meanX = sumX / n;
  const meanY = sumY / n;
  let ssX = 0, ssY = 0;
  for (const { x, y, freq = 1 } of rows) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(freq) || freq <= 0) continue;
    ssX += freq * (x - meanX) ** 2;
    ssY += freq * (y - meanY) ** 2;
  }
  const popVarX = ssX / n;
  const popVarY = ssY / n;
  const sampVarX = n > 1 ? ssX / (n - 1) : 0;
  const sampVarY = n > 1 ? ssY / (n - 1) : 0;

  return {
    n,
    meanX,
    meanY,
    sumX,
    sumX2,
    sumX3,
    sumX4,
    sumY,
    sumY2,
    sumXY,
    sumX2Y,
    popVarX,
    popStdX: Math.sqrt(popVarX),
    sampVarX,
    sampStdX: Math.sqrt(sampVarX),
    popVarY,
    popStdY: Math.sqrt(popVarY),
    sampVarY,
    sampStdY: Math.sqrt(sampVarY),
    minX,
    maxX,
    minY,
    maxY,
  };
}

export type RegModel = 'LINEAR' | 'QUAD' | 'LOG' | 'EXP' | 'AB_EXP' | 'PWR' | 'INV';

export interface RegResult {
  model: RegModel;
  a: number;
  b: number;
  c?: number;
  r?: number;
  r2: number;
  equation: string;
}

export function computeRegression(
  pts: { x: number; y: number; freq?: number }[],
  model: RegModel
): RegResult | { error: string } {
  const weighted = pts
    .map((p) => ({ x: p.x, y: p.y, w: p.freq === undefined ? 1 : Math.max(0, p.freq) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.w) && p.w > 0);
  const nTotal = weighted.reduce((acc, p) => acc + p.w, 0);
  const minDistinct = model === 'QUAD' ? 3 : 2;
  if (new Set(weighted.map(p => p.x)).size < minDistinct || nTotal < minDistinct) {
    return { error: `Need at least ${minDistinct} distinct x values` };
  }

  if (model === 'QUAD') {
    // Fit in a centered, scaled coordinate so large offsets do not destroy x^2.
    const center = weighted.reduce((sum, p) => sum + p.x * p.w, 0) / nTotal;
    const scale = Math.max(...weighted.map(p => Math.abs(p.x - center)));
    let sx = 0, sx2 = 0, sx3 = 0, sx4 = 0, sy = 0, sxy = 0, sx2y = 0;
    for (const { x: rawX, y, w } of weighted) {
      const x = (rawX - center) / scale;
      const x2 = x * x;
      sx += w * x; sx2 += w * x2; sx3 += w * x2 * x; sx4 += w * x2 * x2;
      sy += w * y; sxy += w * x * y; sx2y += w * x2 * y;
    }
    try {
      const sol = math.lusolve(
        [
          [nTotal, sx, sx2],
          [sx, sx2, sx3],
          [sx2, sx3, sx4],
        ],
        [sy, sxy, sx2y]
      ) as number[][];
      const [intercept, slope, curvature] = sol.map((row) => row[0]);
      const c = curvature / scale / scale;
      const b = slope / scale - 2 * c * center;
      const a = intercept - center * (slope / scale - c * center);
      if (![a, b, c].every(Number.isFinite)) return { error: 'Regression out of range' };
      const yMean = sy / nTotal;
      let ssTot = 0, ssRes = 0;
      for (const { x, y, w } of weighted) {
        const u = (x - center) / scale;
        const yHat = intercept + u * (slope + curvature * u);
        ssTot += w * (y - yMean) ** 2;
        ssRes += w * (y - yHat) ** 2;
      }
      const r2 = ssTot === 0 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / ssTot));
      return {
        model,
        a, b, c, r2,
        equation: `y = ${formatNum(a, 5)} + ${formatNum(b, 5)}x + ${formatNum(c, 5)}x²`,
      };
    } catch {
      return { error: 'Singular regression matrix' };
    }
  }

  // Transform to weighted linear U, V
  const transformed: { u: number; v: number; w: number }[] = [];
  for (const { x, y, w } of weighted) {
    if (model === 'LINEAR') transformed.push({ u: x, v: y, w });
    else if (model === 'LOG') {
      if (x <= 0) return { error: 'LOG requires x > 0' };
      transformed.push({ u: Math.log(x), v: y, w });
    } else if (model === 'EXP' || model === 'AB_EXP') {
      if (y <= 0) return { error: `${model === 'EXP' ? 'e-EXP' : 'ab-EXP'} requires y > 0` };
      transformed.push({ u: x, v: Math.log(y), w });
    } else if (model === 'PWR') {
      if (x <= 0 || y <= 0) return { error: 'PWR requires x > 0, y > 0' };
      transformed.push({ u: Math.log(x), v: Math.log(y), w });
    } else {
      if (x === 0) return { error: 'INV requires x ≠ 0' };
      transformed.push({ u: 1 / x, v: y, w });
    }
  }

  const meanU = transformed.reduce((sum, t) => sum + t.w * t.u, 0) / nTotal;
  const meanV = transformed.reduce((sum, t) => sum + t.w * t.v, 0) / nTotal;
  let uu = 0, vv = 0, uv = 0;
  for (const { u, v, w } of transformed) {
    uu += w * (u - meanU) ** 2;
    vv += w * (v - meanV) ** 2;
    uv += w * (u - meanU) * (v - meanV);
  }
  if (uu === 0) return { error: 'Cannot fit vertical data' };
  const B = uv / uu;
  const A = meanV - B * meanU;
  const r = vv === 0 ? 0 : uv / Math.sqrt(uu * vv);
  const r2 = r * r;

  if (model === 'LINEAR') {
    return { model, a: A, b: B, r, r2, equation: `y = ${formatNum(A, 5)} + ${formatNum(B, 5)}x` };
  }
  if (model === 'LOG') {
    return { model, a: A, b: B, r, r2, equation: `y = ${formatNum(A, 5)} + ${formatNum(B, 5)}·ln(x)` };
  }
  if (model === 'EXP') {
    const a = Math.exp(A);
    return { model, a, b: B, r, r2, equation: `y = ${formatNum(a, 5)}·e^(${formatNum(B, 5)}x)` };
  }
  if (model === 'AB_EXP') {
    const a = Math.exp(A);
    const b = Math.exp(B);
    return { model, a, b, r, r2, equation: `y = ${formatNum(a, 5)}·${formatNum(b, 5)}^x` };
  }
  if (model === 'PWR') {
    const a = Math.exp(A);
    return { model, a, b: B, r, r2, equation: `y = ${formatNum(a, 5)}·x^(${formatNum(B, 5)})` };
  }
  return { model, a: A, b: B, r, r2, equation: `y = ${formatNum(A, 5)} + ${formatNum(B, 5)}/x` };
}

/**
 * Estimate ŷ from x using a fitted regression result (Casio fx-991EX p.22).
 */
export function estimateYHat(reg: RegResult, x: number): number | { error: string } {
  if (!Number.isFinite(x)) return { error: 'Invalid x' };
  const { model, a, b, c = 0 } = reg;
  if (model === 'LINEAR') return a + b * x;
  if (model === 'QUAD') return a + b * x + c * x * x;
  if (model === 'LOG') {
    if (x <= 0) return { error: 'Math ERROR: x > 0 required for ln(x)' };
    return a + b * Math.log(x);
  }
  if (model === 'EXP') return a * Math.exp(b * x);
  if (model === 'AB_EXP') return a * Math.pow(b, x);
  if (model === 'PWR') {
    if (x <= 0) return { error: 'Math ERROR: x > 0 required for power model' };
    return a * Math.pow(x, b);
  }
  // INV
  if (x === 0) return { error: 'Math ERROR: division by zero' };
  return a + b / x;
}

/**
 * Estimate x̂ (or x̂1, x̂2 for quadratic) from y using a fitted regression result (fx-991EX p.22).
 */
export function estimateXHat(reg: RegResult, y: number): number[] | { error: string } {
  if (!Number.isFinite(y)) return { error: 'Invalid y' };
  const { model, a, b, c = 0 } = reg;
  if (model === 'LINEAR') {
    if (b === 0) return { error: 'Math ERROR: b = 0' };
    return [(y - a) / b];
  }
  if (model === 'QUAD') {
    if (c === 0) {
      if (b === 0) return { error: 'Math ERROR' };
      return [(y - a) / b];
    }
    const disc = b * b - 4 * c * (a - y);
    if (disc < 0) return { error: 'Math ERROR: no real x̂' };
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(disc));
    if (q === 0) return [0, 0];
    return b < 0 ? [(a - y) / q, q / c] : [q / c, (a - y) / q];
  }
  if (model === 'LOG') {
    if (b === 0) return { error: 'Math ERROR: b = 0' };
    return [Math.exp((y - a) / b)];
  }
  if (model === 'EXP') {
    if (a === 0 || y / a <= 0 || b === 0) return { error: 'Math ERROR' };
    return [Math.log(y / a) / b];
  }
  if (model === 'AB_EXP') {
    if (a === 0 || y / a <= 0 || b <= 0 || Math.abs(b - 1) < 1e-14) return { error: 'Math ERROR' };
    return [Math.log(y / a) / Math.log(b)];
  }
  if (model === 'PWR') {
    if (a === 0 || y / a <= 0 || b === 0) return { error: 'Math ERROR' };
    return [Math.exp(Math.log(y / a) / b)];
  }
  // INV: y = a + b/x => x = b / (y - a)
  if (y === a) return { error: 'Math ERROR: y = a' };
  return [b / (y - a)];
}

/**
 * Standard normal distribution P(t), Q(t), R(t), and variate ▸t (Casio fx-991EX pp. 23–24).
 * P(t): area from -∞ to t
 * Q(t): area from 0 to t
 * R(t): area from t to +∞
 */
export function stdNormalP(t: number): number {
  return stdNormalR(-t);
}

export function stdNormalQ(t: number): number {
  return 0.5 * erf(t / Math.SQRT2);
}

export function stdNormalR(t: number): number {
  if (t < 3) return 0.5 * (1 - erf(t / Math.SQRT2));
  // Laplace continued fraction for the Mills ratio avoids subtracting nearly equal numbers.
  let tail = 0;
  for (let i = 64; i > 0; i--) tail = i / (t + tail);
  return normalPD(t, 0, 1) / (t + tail);
}

export function xToStandardT(x: number, mean: number, popStd: number): number | { error: string } {
  if (!Number.isFinite(popStd) || popStd <= 0) return { error: 'Math ERROR: σx = 0' };
  return (x - mean) / popStd;
}

/* -------------------------------------------------------------------------- */
/*                               Distributions                                */
/* -------------------------------------------------------------------------- */

function erf(x: number): number {
  return math.erf(x);
}

export function normalPD(x: number, mu: number, sigma: number): number {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

export function normalCD(lower: number, upper: number, mu: number, sigma: number): number {
  const lo = (lower - mu) / sigma;
  const hi = (upper - mu) / sigma;
  const mass = lo >= 0 ? stdNormalR(lo) - stdNormalR(hi) :
    hi <= 0 ? stdNormalP(hi) - stdNormalP(lo) : stdNormalQ(hi) - stdNormalQ(lo);
  return Math.max(0, Math.min(1, mass));
}

/**
 * Acklam's inverse standard normal CDF approximation.
 */
export function invNormalCD(area: number, mu: number, sigma: number): number {
  if (area <= 0 || area >= 1) return NaN;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number, r: number, z: number;

  if (area < pLow) {
    q = Math.sqrt(-2 * Math.log(area));
    z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (area <= pHigh) {
    q = area - 0.5;
    r = q * q;
    z = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
        (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - area));
    z = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
         ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  // Refine the smaller tail, including probabilities too small for 1 - area.
  const residual = z < 0 ? area - stdNormalP(z) : stdNormalR(z) - (1 - area);
  const density = normalPD(z, 0, 1);
  if (density > 0) z += residual / density;
  return mu + z * sigma;
}

export function binomialPD(k: number, n: number, p: number): number {
  if (k < 0 || k > n || p < 0 || p > 1) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  const logComb = math.lgamma(n + 1) - math.lgamma(k + 1) - math.lgamma(n - k + 1);
  return Math.exp(logComb + k * Math.log(p) + (n - k) * Math.log1p(-p));
}

// Sum away from the mode so terms decrease. Bound work even for a very large
// value pasted into a live field. Never present a partial sum as a probability.
function probabilityTail(term: number, start: number, step: number, ratio: (i: number) => number) {
  let sum = term;
  for (let count = 0, i = start; count < 100000; count++, i += step) {
    if (term === 0) return Math.min(1, sum);
    term *= ratio(i);
    if (!Number.isFinite(term)) return NaN;
    if (sum + term === sum) return Math.min(1, sum);
    sum += term;
  }
  return NaN;
}

export function binomialCD(k: number, n: number, p: number): number {
  if (k < 0) return 0;
  if (k >= n || p === 0) return 1;
  if (p === 1) return 0;
  if (k < n * p) {
    return probabilityTail(binomialPD(k, n, p), k, -1, i => i / (n - i + 1) * ((1 - p) / p));
  }
  return 1 - probabilityTail(binomialPD(k + 1, n, p), k + 1, 1, i => (n - i) / (i + 1) * (p / (1 - p)));
}

export function poissonPD(k: number, lambda: number): number {
  if (k < 0 || lambda <= 0) return 0;
  return Math.exp(-lambda + k * Math.log(lambda) - math.lgamma(k + 1));
}

export function poissonCD(k: number, lambda: number): number {
  if (k < 0) return 0;
  if (k < lambda) return probabilityTail(poissonPD(k, lambda), k, -1, i => i / lambda);
  return 1 - probabilityTail(poissonPD(k + 1, lambda), k + 1, 1, i => lambda / (i + 1));
}

/* -------------------------------------------------------------------------- */
/*                           Spreadsheet (5 x 45)                             */
/* -------------------------------------------------------------------------- */

const COLS = ['A', 'B', 'C', 'D', 'E'];
export const SHEET_MAX_ROWS = 45;
export const SHEET_MAX_COLS = 5;

const CELL_REF_RE = /(\$?)([A-E])(\$?)([1-9]|[1-3][0-9]|4[0-5])\b/gi;
const RANGE_REF_RE = /((\$?[A-E]\$?(?:[1-9]|[1-3][0-9]|4[0-5])):((\$?[A-E]\$?(?:[1-9]|[1-3][0-9]|4[0-5]))))\b/gi;

export interface ParsedCellRef {
  r: number;
  c: number;
  absCol: boolean;
  absRow: boolean;
}

export function parseCellRef(ref: string): ParsedCellRef | null {
  const m = /^(\$?)([A-E])(\$?)([1-9]|[1-3][0-9]|4[0-5])$/i.exec(ref.trim());
  if (!m) return null;
  const c = COLS.indexOf(m[2].toUpperCase());
  const r = parseInt(m[4], 10) - 1;
  return { r, c, absCol: m[1] === '$', absRow: m[3] === '$' };
}

export function formatCellRef(r: number, c: number, absCol = false, absRow = false): string {
  const colStr = c >= 0 && c < SHEET_MAX_COLS ? COLS[c] : '?';
  const rowStr = r >= 0 && r < SHEET_MAX_ROWS ? String(r + 1) : '?';
  return `${absCol ? '$' : ''}${colStr}${absRow ? '$' : ''}${rowStr}`;
}

export function parseSheetRange(rangeStr: string): { r0: number; r1: number; c0: number; c1: number } | null {
  const parts = rangeStr.trim().split(':');
  if (parts.length !== 2) return null;
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return null;
  return {
    r0: Math.min(start.r, end.r),
    r1: Math.max(start.r, end.r),
    c0: Math.min(start.c, end.c),
    c1: Math.max(start.c, end.c),
  };
}

function expandRange(rangeStr: string): { r: number; c: number }[] {
  const bounds = parseSheetRange(rangeStr);
  if (!bounds) return [];
  const out: { r: number; c: number }[] = [];
  for (let r = bounds.r0; r <= bounds.r1; r++) {
    for (let c = bounds.c0; c <= bounds.c1; c++) out.push({ r, c });
  }
  return out;
}

/**
 * Shift relative cell references by (dRow, dCol), keeping $-locked row/col fixed.
 * Out-of-bounds references become `?` matching Casio fx-991EX p.34.
 */
export function shiftFormulaReferences(formula: string, dRow: number, dCol: number): string {
  return formula.replace(CELL_REF_RE, (_full, absC: string, colL: string, absR: string, rowS: string, offset: number, str: string) => {
    // Avoid matching inside identifiers like `MAX1` while allowing implicit mult like `2A1`
    const prev = offset > 0 ? str[offset - 1] : '';
    if (/[a-zA-Z_]/.test(prev) || (/\d/.test(prev) && /^[eE]\d/.test(str.slice(offset)))) return _full;
    const isAbsCol = absC === '$';
    const isAbsRow = absR === '$';
    const baseC = COLS.indexOf(colL.toUpperCase());
    const baseR = parseInt(rowS, 10) - 1;
    const nextC = isAbsCol ? baseC : baseC + dCol;
    const nextR = isAbsRow ? baseR : baseR + dRow;
    return formatCellRef(nextR, nextC, isAbsCol, isAbsRow);
  });
}

/**
 * Insert explicit `*` for Casio-style implicit multiplication in spreadsheet formulas
 * e.g. `2A1` -> `2*A1`, `2$A$1` -> `2*$A$1`.
 */
function preprocessSheetImplicitMul(expr: string): string {
  return expr
    // 2A1 is multiplication, while 2E3 is scientific notation. Use 2*E3 for a cell.
    .replace(/(\d)(\$?[A-E]\$?\d+)/gi, (match, digit, ref) =>
      /^[eE]\d/.test(ref) ? match : digit + '*' + ref)
    .replace(/(\))(\(|[A-E]\$?\d+|\$[A-E]\$?\d+)/gi, '$1*$2');
}

/**
 * Evaluate a single spreadsheet formula/expression string against current cell values.
 */
function sheetNumber(value: number | string | undefined): number | undefined {
  if (typeof value === 'string' && value.startsWith('#')) throw new Error(value);
  return typeof value === 'number' ? value : undefined;
}

function expandAggregates(expr: string, cell: (r: number, c: number) => number | string | undefined) {
  return expr.replace(/\b(SUM|MEAN|AVG|MIN|MAX)\(([^()]+)\)/gi, (_, fn: string, range: string) => {
    const coords = expandRange(range);
    if (!coords.length) throw new Error('Invalid range');
    const values = coords.map(({ r, c }) => sheetNumber(cell(r, c)))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (!values.length) return '(0)';
    const op = fn.toUpperCase();
    const sum = values.reduce((a, b) => a + b, 0);
    const result = op === 'SUM' ? sum : op === 'MIN' ? Math.min(...values) :
      op === 'MAX' ? Math.max(...values) : sum / values.length;
    // Preserve the sign when the aggregate is used as the base of a power.
    return `(${result})`;
  });
}

export function evaluateSpreadsheet(grid: string[][]): (number | string)[][] {
  const cache: (number | string | null)[][] = grid.map((row) => row.map(() => null));
  const visiting = new Set<string>();

  const evalCell = (r: number, c: number): number | string => {
    if (r < 0 || r >= grid.length || c < 0 || c >= (grid[0]?.length ?? 0)) return '#REF!';
    if (cache[r][c] !== null) return cache[r][c]!;
    const key = `${r},${c}`;
    if (visiting.has(key)) return '#CYCLE';
    visiting.add(key);

    const raw = (grid[r]?.[c] ?? '').trim();
    if (!raw) {
      visiting.delete(key);
      cache[r][c] = '';
      return '';
    }
    if (!raw.startsWith('=')) {
      const n = Number(raw);
      const val = Number.isNaN(n) ? raw : n;
      visiting.delete(key);
      cache[r][c] = val;
      return val;
    }

    try {
      const body = raw.slice(1).trim();
      if (!body) {
        visiting.delete(key);
        cache[r][c] = 0;
        return 0;
      }
      if (/\?/.test(body)) {
        visiting.delete(key);
        cache[r][c] = '#REF!';
        return '#REF!';
      }

      let expr = preprocessSheetImplicitMul(body);

      expr = expandAggregates(expr, evalCell);

      // Reject bare unconsumed range refs
      RANGE_REF_RE.lastIndex = 0;
      if (RANGE_REF_RE.test(expr)) throw new Error('#REF!');

      // Replace single cell references A1..E45, $A$1, $A1, A$1
      expr = expr.replace(CELL_REF_RE, (m, _ac, _col, _ar, _row, offset: number, str: string) => {
        const prev = offset > 0 ? str[offset - 1] : '';
        if (/[a-zA-Z_]/.test(prev) || (/\d/.test(prev) && /^[eE]\d/.test(str.slice(offset)))) return m;
        const ref = parseCellRef(m);
        if (!ref) return m;
        const v = sheetNumber(evalCell(ref.r, ref.c));
        return typeof v === 'number' ? `(${v})` : '0';
      });

      const res = Number(math.evaluate(normalizeOperators(expr)));
      visiting.delete(key);
      cache[r][c] = Number.isFinite(res) ? res : '#ERR';
      return cache[r][c]!;
    } catch (e) {
      visiting.delete(key);
      const msg = e instanceof Error ? e.message : '';
      cache[r][c] = msg === '#CYCLE' ? '#CYCLE' : msg === '#REF!' ? '#REF!' : '#ERR';
      return cache[r][c]!;
    }
  };

  return grid.map((row, r) => row.map((_, c) => evalCell(r, c)));
}

/**
 * Evaluate a constant expression (without leading `=`) in the context of the current grid.
 * Used when committing a constant cell or executing Fill Value (manual pp. 33, 36).
 */
export function evalSpreadsheetConstant(raw: string, grid: string[][]): number | string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('=')) return trimmed;
  const num = Number(trimmed);
  if (!Number.isNaN(num) && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(trimmed)) return num;

  // Evaluate constant expression using current evaluated snapshot
  const snapshot = evaluateSpreadsheet(grid);
  try {
    let expr = preprocessSheetImplicitMul(trimmed);
    expr = expandAggregates(expr, (r, c) => snapshot[r]?.[c]);
    RANGE_REF_RE.lastIndex = 0;
    if (RANGE_REF_RE.test(expr)) return '#REF!';
    expr = expr.replace(CELL_REF_RE, (m, _ac, _col, _ar, _row, offset: number, str: string) => {
      const prev = offset > 0 ? str[offset - 1] : '';
      if (/[a-zA-Z_]/.test(prev) || (/\d/.test(prev) && /^[eE]\d/.test(str.slice(offset)))) return m;
      const ref = parseCellRef(m);
      if (!ref) return m;
      const v = sheetNumber(snapshot[ref.r]?.[ref.c]);
      return typeof v === 'number' ? `(${v})` : '0';
    });
    const res = Number(math.evaluate(normalizeOperators(expr)));
    return Number.isFinite(res) ? res : '#ERR';
  } catch {
    return '#ERR';
  }
}

/**
 * Casio fx-991EX Fill Formula (manual p. 36):
 * Shifts relative refs relative to the upper-left cell of `rangeStr`, keeping `$`-locked refs fixed.
 * Leading `=` is optional and automatically added.
 */
export function fillSpreadsheetFormula(
  grid: string[][],
  rawForm: string,
  rangeStr: string
): { grid: string[][] } | { error: string } {
  const bounds = parseSheetRange(rangeStr);
  if (!bounds) return { error: 'Range ERROR (use e.g. B1:B3)' };
  const body = rawForm.trim().replace(/^=/, '').trim();
  if (!body) return { error: 'Enter a formula (e.g. 2A1-3)' };

  const next = grid.map((row) => [...row]);
  for (let r = bounds.r0; r <= bounds.r1; r++) {
    for (let c = bounds.c0; c <= bounds.c1; c++) {
      const shifted = shiftFormulaReferences(body, r - bounds.r0, c - bounds.c0);
      next[r][c] = `=${shifted}`;
    }
  }
  return { grid: next };
}

/**
 * Casio fx-991EX Fill Value (manual p. 36):
 * Evaluates `rawValue` relative to each target cell (starting from top-left of `rangeStr`)
 * and writes the resulting constant values into the range.
 */
export function fillSpreadsheetValue(
  grid: string[][],
  rawValue: string,
  rangeStr: string
): { grid: string[][] } | { error: string } {
  const bounds = parseSheetRange(rangeStr);
  if (!bounds) return { error: 'Range ERROR (use e.g. C1:C3)' };
  const body = rawValue.trim().replace(/^=/, '').trim();
  if (!body) return { error: 'Enter a constant or expression (e.g. B1×3)' };

  const next = grid.map((row) => [...row]);
  for (let r = bounds.r0; r <= bounds.r1; r++) {
    for (let c = bounds.c0; c <= bounds.c1; c++) {
      const shifted = shiftFormulaReferences(body, r - bounds.r0, c - bounds.c0);
      const val = evalSpreadsheetConstant(shifted, next);
      next[r][c] = typeof val === 'number' ? formatNum(val, 10) : String(val);
    }
  }
  return { grid: next };
}

/* -------------------------------------------------------------------------- */
/*                             Inequality Solver                              */
/* -------------------------------------------------------------------------- */

export interface InequalitySolution {
  interval: string;
  algebraic: string;
  roots: number[];
  kind: 'INTERVAL' | 'ALL_REAL' | 'NO_SOLUTION' | 'POINT' | 'ERROR';
}

export function solvePolyInequalityDetailed(
  coeffs: number[],
  op: '>' | '>=' | '<' | '<='
): InequalitySolution {
  const inclusive = op === '>=' || op === '<=';
  const sym = op === '>=' ? '≤' : op === '<=' ? '≤' : '<';

  // Strip leading zeros for true degree
  let trimmed = [...coeffs];
  while (trimmed.length > 1 && trimmed[0] === 0) trimmed.shift();

  // Constant polynomial case (e.g. 0x² + 0x + c)
  if (trimmed.length === 1) {
    const c = trimmed[0];
    const ok = op === '>' ? c > 0 : op === '>=' ? c >= 0 : op === '<' ? c < 0 : c <= 0;
    return ok
      ? { interval: '(-∞, ∞)', algebraic: 'All Real Numbers', roots: [], kind: 'ALL_REAL' }
      : { interval: '∅', algebraic: 'No Solution', roots: [], kind: 'NO_SOLUTION' };
  }

  let rootsInfo: ReturnType<typeof solvePolynomial>;
  try {
    rootsInfo = solvePolynomial(trimmed, 'DEG');
  } catch {
    return { interval: '—', algebraic: 'Math ERROR: roots could not be verified', roots: [], kind: 'ERROR' };
  }
  const realRoots: number[] = [];
  for (const r of rootsInfo) {
    if (!r.isComplex) {
      const val = r.raw.re;
      if (Number.isFinite(val) && !realRoots.some((x) => Math.abs(x - val) <= 1e-12 * Math.max(Math.abs(x), Math.abs(val)))) {
        realRoots.push(val);
      }
    }
  }
  realRoots.sort((a, b) => a - b);

  // The sign at +infinity is the leading sign. Crossing a root changes
  // it once per multiplicity. This avoids probes that round back to an endpoint.
  const real = rootsInfo.filter(r => !r.isComplex).map(r => r.raw.re);
  const wantPositive = op === '>' || op === '>=';

  const bounds = [-Infinity, ...realRoots, Infinity];
  const rawSegments: { lo: number; hi: number }[] = [];

  for (let i = 0; i < bounds.length - 1; i++) {
    const lo = bounds[i];
    const hi = bounds[i + 1];
    const crossings = real.filter(x => x >= hi || Math.abs(x - hi) <= 1e-12 * Math.abs(hi)).length;
    const positive = hi === Infinity ? trimmed[0] > 0 : (trimmed[0] > 0) !== (crossings % 2 === 1);
    if (positive === wantPositive) {
      // Merge adjacent intervals if inclusive (e.g. x² ≥ 0 => (-∞, 0] ∪ [0, ∞) => All Real Numbers)
      if (inclusive && rawSegments.length > 0 && rawSegments[rawSegments.length - 1].hi === lo) {
        rawSegments[rawSegments.length - 1].hi = hi;
      } else {
        rawSegments.push({ lo, hi });
      }
    }
  }

  if (rawSegments.length === 0) {
    if (inclusive && realRoots.length > 0) {
      const pts = realRoots.map((r) => `x = ${formatNum(r, 6)}`).join(', ');
      return { interval: `{${realRoots.map((r) => formatNum(r, 6)).join(', ')}}`, algebraic: pts, roots: realRoots, kind: 'POINT' };
    }
    return { interval: '∅', algebraic: 'No Solution', roots: realRoots, kind: 'NO_SOLUTION' };
  }

  if (rawSegments.length === 1 && rawSegments[0].lo === -Infinity && rawSegments[0].hi === Infinity) {
    return { interval: '(-∞, ∞)', algebraic: 'All Real Numbers', roots: realRoots, kind: 'ALL_REAL' };
  }

  // Handle strict inequality excluding only isolated roots (e.g. x² > 0 => x ≠ 0)
  // Even-multiplicity zeros can be isolated from other solution intervals.
  if (inclusive) {
    for (const root of realRoots) {
      if (!rawSegments.some(({ lo, hi }) => lo <= root && root <= hi)) {
        rawSegments.push({ lo: root, hi: root });
      }
    }
    rawSegments.sort((a, b) => a.lo - b.lo);
  }
  const intervalStrs = rawSegments.map(({ lo, hi }) => {
    if (lo === hi) return '{' + formatNum(lo, 6) + '}';
    const leftBr = lo === -Infinity ? '(' : inclusive ? '[' : '(';
    const rightBr = hi === Infinity ? ')' : inclusive ? ']' : ')';
    const loStr = lo === -Infinity ? '-∞' : formatNum(lo, 6);
    const hiStr = hi === Infinity ? '∞' : formatNum(hi, 6);
    return `${leftBr}${loStr}, ${hiStr}${rightBr}`;
  });

  const algStrs = rawSegments.map(({ lo, hi }) => {
    if (lo === hi) return 'x = ' + formatNum(lo, 6);
    if (lo === -Infinity) return `x ${sym} ${formatNum(hi, 6)}`;
    if (hi === Infinity) return `${formatNum(lo, 6)} ${sym} x`;
    return `${formatNum(lo, 6)} ${sym} x ${sym} ${formatNum(hi, 6)}`;
  });

  return {
    interval: intervalStrs.join(' ∪ '),
    algebraic: algStrs.join(', '),
    roots: realRoots,
    kind: 'INTERVAL',
  };
}

export function solvePolyInequality(
  coeffs: number[],
  op: '>' | '>=' | '<' | '<='
): string {
  const res = solvePolyInequalityDetailed(coeffs, op);
  if (res.kind === 'ALL_REAL') return 'All Real Numbers (ℝ)';
  if (res.kind === 'NO_SOLUTION') return 'No Solution (∅)';
  return res.interval;
}
