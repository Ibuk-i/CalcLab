import { type Complex } from 'mathjs';
import { cleanZero, formatComplexDual, formatNum, math, evaluateExpression } from './mathEngine';
import type { AngleUnit, BaseType } from './types';

/* -------------------------------------------------------------------------- */
/*                                Base-N Solver                               */
/* -------------------------------------------------------------------------- */

export function parseBaseN(input: string, base: BaseType): number | null {
  const clean = input.trim().toUpperCase();
  if (!clean) return 0;
  const radix = base === 'DEC' ? 10 : base === 'HEX' ? 16 : base === 'BIN' ? 2 : 8;
  const validPattern =
    base === 'DEC'
      ? /^-?[0-9]+$/
      : base === 'HEX'
        ? /^-?[0-9A-F]+$/
        : base === 'BIN'
          ? /^-?[01]+$/
          : /^-?[0-7]+$/;
  if (!validPattern.test(clean)) return null;
  const val = parseInt(clean, radix);
  return Number.isNaN(val) ? null : val | 0; // 32-bit signed integer like 991EX
}

export function formatBaseN(val: number, base: BaseType): string {
  const int32 = val | 0;
  if (base === 'DEC') return int32.toString(10);
  const u32 = int32 >>> 0;
  if (base === 'HEX') return u32.toString(16).toUpperCase();
  if (base === 'BIN') return u32.toString(2);
  return u32.toString(8);
}

/* -------------------------------------------------------------------------- */
/*                          Matrix & Complex Matrix                           */
/* -------------------------------------------------------------------------- */

export function parseCellToComplex(cell: string, angleUnit: AngleUnit): Complex {
  const trimmed = cell.trim();
  if (!trimmed) return math.complex(0, 0);
  const { rawValue: val } = evaluateExpression(trimmed, angleUnit, 'COMPLEX');
  if (math.isComplex(val)) return val;
  if (typeof val === 'number' && Number.isFinite(val)) return math.complex(val, 0);
  throw new Error(`Syntax ERROR: invalid cell "${cell}" (use 3, 3+4i, 3+j4, or 10∠-30)`);
}

export function parseColumnVector(cells: string[], angleUnit: AngleUnit): Complex[] {
  return cells.map((c) => parseCellToComplex(c, angleUnit));
}

export function parseMatrixCells(cells: string[][], angleUnit: AngleUnit): Complex[][] {
  return cells.map((row) => row.map((c) => parseCellToComplex(c, angleUnit)));
}

export interface MatrixResultCell {
  rect: string;
  polar: string;
  isComplex: boolean;
}

export function formatMatrixResult(mat: unknown, angleUnit: AngleUnit): (MatrixResultCell & { real: number; imag: number })[][] {
  const arr = (math.isMatrix(mat) ? mat.toArray() : mat) as unknown[];
  const rows = Array.isArray(arr[0]) ? (arr as unknown[][]) : [arr];
  return rows.map((row) =>
    row.map((entry) => {
      if (math.isComplex(entry)) {
        const c = entry as Complex;
        const hasIm = cleanZero(c.im) !== 0;
        const dual = formatComplexDual(c, angleUnit);
        return {
          real: c.re, imag: c.im,
          rect: dual.rectText,
          polar: dual.polarText,
          isComplex: hasIm,
        };
      }
      const n = cleanZero(Number(entry));
      return {
        real: Number(entry), imag: 0,
        rect: formatNum(n, 6),
        polar: `${formatNum(Math.abs(n), 6)} ∠ ${n < 0 ? (angleUnit === 'DEG' ? '180°' : '3.1416 rad') : angleUnit === 'DEG' ? '0°' : '0 rad'}`,
        isComplex: false,
      };
    })
  );
}

/* -------------------------------------------------------------------------- */
/*                               Vector Solver                                */
/* -------------------------------------------------------------------------- */

export function evaluateVectorOp(
  a: number[],
  b: number[],
  op: 'ADD' | 'SUB' | 'DOT' | 'CROSS' | 'MAG_A' | 'UNIT_A' | 'ANGLE',
  angleUnit: AngleUnit
): { label: string; value: string } {
  if (op === 'ADD') {
    const res = a.map((v, i) => formatNum(v + (b[i] ?? 0)));
    return { label: 'VctA + VctB', value: `[ ${res.join(', ')} ]` };
  }
  if (op === 'SUB') {
    const res = a.map((v, i) => formatNum(v - (b[i] ?? 0)));
    return { label: 'VctA − VctB', value: `[ ${res.join(', ')} ]` };
  }
  if (op === 'DOT') {
    const dot = a.reduce((acc, v, i) => acc + v * (b[i] ?? 0), 0);
    return { label: 'VctA · VctB', value: formatNum(dot) };
  }
  if (op === 'CROSS') {
    const a3 = [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0];
    const b3 = [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0];
    const cx = a3[1] * b3[2] - a3[2] * b3[1];
    const cy = a3[2] * b3[0] - a3[0] * b3[2];
    const cz = a3[0] * b3[1] - a3[1] * b3[0];
    return { label: 'VctA × VctB', value: `[ ${formatNum(cx)}, ${formatNum(cy)}, ${formatNum(cz)} ]` };
  }
  if (op === 'MAG_A') {
    const mag = Math.hypot(...a);
    return { label: '|VctA|', value: formatNum(mag) };
  }
  if (op === 'UNIT_A') {
    const mag = Math.hypot(...a);
    if (mag === 0) return { label: 'Unit(VctA)', value: 'Math ERROR' };
    const unit = a.map((v) => formatNum(v / mag, 5));
    return { label: 'Unit(VctA)', value: `[ ${unit.join(', ')} ]` };
  }
  // ANGLE
  const magA = Math.hypot(...a);
  const magB = Math.hypot(...b);
  if (magA === 0 || magB === 0) return { label: '∠(VctA, VctB)', value: 'Math ERROR' };
  const dot = a.reduce((acc, v, i) => acc + v * (b[i] ?? 0), 0);
  const cosT = Math.max(-1, Math.min(1, dot / (magA * magB)));
  const rad = Math.acos(cosT);
  const val = angleUnit === 'DEG' ? `${formatNum((rad * 180) / Math.PI)}°` : `${formatNum(rad)} rad`;
  return { label: '∠(VctA, VctB)', value: val };
}

/* -------------------------------------------------------------------------- */
/*                              Equation Solver                               */
/* -------------------------------------------------------------------------- */

/**
 * Solve linear system A * x = b using math.lusolve
 */
export function solveLinearSystem(A: number[][], b: number[]): string[] {
  // lusolve may return one arbitrary solution for a rank-deficient system.
  const scales = A.map(row => Math.max(...row.map(Math.abs)));
  const scaled = A.map((row, i) => {
    const scale = scales[i];
    if (!scale) throw new Error('Singular system');
    return row.map(v => v / scale);
  });
  const { U } = math.lup(scaled);
  if ((U as number[][]).some((row, i) => Math.abs(row[i]) <= Number.EPSILON * A.length)) {
    throw new Error('Singular system');
  }
  const sol = math.lusolve(scaled, b.map((value, i) => value / scales[i])) as number[][];
  if (!sol.every(row => Number.isFinite(row[0]))) throw new Error('Solution out of range');
  return sol.map((row) => formatNum(cleanZero(row[0]), 8));
}

/**
 * Solve polynomial a_n x^n + ... + a_0 = 0 using Durand-Kerner method.
 * coeffs[0] is leading coefficient a_n.
 */
export function solvePolynomial(coeffs: number[], angleUnit: AngleUnit): { raw: Complex; rect: string; polar: string; isComplex: boolean }[] {
  // Strip leading zeros
  let c = [...coeffs];
  while (c.length > 1 && c[0] === 0) {
    c.shift();
  }
  const deg = c.length - 1;
  if (deg <= 0) return [];

  // Normalize monic polynomial
  const lead = c[0];
  const monic = c.map((v) => v / lead);
  if (!monic.every(Number.isFinite)) throw new RangeError('Coefficients out of range');

  if (deg === 1) {
    const r = math.complex(-monic[1], 0);
    const dual = formatComplexDual(r, angleUnit);
    return [{ raw: r, rect: dual.rectText, polar: dual.polarText, isComplex: false }];
  }

  if (deg === 2) {
    const b = monic[1];
    const d = monic[2];
    const disc = b * b - 4 * d;
    // Use the product of roots to avoid cancellation in the smaller root.
    const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(Math.max(0, disc)));
    const other = q === 0 ? 0 : d / q;
    const roots: Complex[] =
      disc >= 0
        ? [math.complex(Math.max(q, other), 0), math.complex(Math.min(q, other), 0)]
        : [math.complex(-b / 2, Math.sqrt(-disc) / 2), math.complex(-b / 2, -Math.sqrt(-disc) / 2)];
    return roots.map((r) => {
      const dual = formatComplexDual(r, angleUnit);
      return { raw: r, rect: dual.rectText, polar: dual.polarText, isComplex: r.im !== 0 };
    });
  }

  if (monic[deg] === 0) {
    const zero = math.complex(0, 0);
    const dual = formatComplexDual(zero, angleUnit);
    return [...solvePolynomial(monic.slice(0, -1), angleUnit),
      { raw: zero, rect: dual.rectText, polar: dual.polarText, isComplex: false }];
  }

  // Even quartics reduce to a quadratic in x², including repeated complex roots.
  if (deg === 4 && monic[1] === 0 && monic[3] === 0) {
    return solvePolynomial([1, monic[2], monic[4]], angleUnit).flatMap(({ raw }) => {
      const root = math.sqrt(raw) as Complex;
      return [root, math.complex(-root.re, -root.im)].map(z => {
        const dual = formatComplexDual(z, angleUnit);
        return { raw: z, rect: dual.rectText, polar: dual.polarText, isComplex: z.im !== 0 };
      });
    });
  }

  // Repeated real roots are also roots of the derivative. Deflate only
  // after checking the remainder against the polynomial's rounding error.
  const derivative = monic.slice(0, deg).map((a, i) => a * (deg - i));
  for (const point of solvePolynomial(derivative, angleUnit)) {
    if (point.isComplex) continue;
    const x = point.raw.re;
    if (!Number.isFinite(x)) continue;
    const quotient = [1];
    let scale = 1;
    for (const a of monic.slice(1)) {
      quotient.push(quotient[quotient.length - 1] * x + a);
      scale = scale * Math.abs(x) + Math.abs(a);
    }
    const remainder = quotient.pop()!;
    if (Number.isFinite(scale) && Math.abs(remainder) <= 8 * Number.EPSILON * scale) {
      const dual = formatComplexDual(math.complex(x, 0), angleUnit);
      return [{ raw: math.complex(x, 0), rect: dual.rectText, polar: dual.polarText, isComplex: false },
        ...solvePolynomial(quotient, angleUnit)];
    }
  }

  // Solve in z = x / scale. The coefficient of z^(n-i) scales by scale^i,
  // so the starting circle stays bounded even for tiny or huge roots.
  const scale = Math.max(...monic.slice(1).map((a, i) => Math.abs(a) ** (1 / (i + 1))));
  const scaled = monic.map((a, i) => {
    for (let j = 0; j < i; j++) a /= scale;
    return a;
  });
  const roots: Complex[] = [];
  for (let k = 0; k < deg; k++) {
    const angle = (2 * Math.PI * k) / deg + 0.37;
    const radius = 1.5;
    roots.push(math.complex(radius * Math.cos(angle), radius * Math.sin(angle)));
  }

  const evalPoly = (z: Complex): Complex => {
    let acc = math.complex(monic[0], 0);
    for (let i = 1; i < monic.length; i++) {
      acc = math.add(math.multiply(acc, z), scaled[i]) as Complex;
    }
    return acc;
  };

  for (let iter = 0; iter < 240; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      let denom = math.complex(1, 0);
      for (let j = 0; j < deg; j++) {
        if (i !== j) {
          denom = math.multiply(denom, math.subtract(roots[i], roots[j])) as Complex;
        }
      }
      const pVal = evalPoly(roots[i]);
      const delta = math.divide(pVal, denom) as Complex;
      roots[i] = math.subtract(roots[i], delta) as Complex;
      maxStep = Math.max(maxStep, Math.hypot(delta.re, delta.im) / Math.max(Number.MIN_VALUE, Math.hypot(roots[i].re, roots[i].im)));
    }
    if (maxStep < 1e-12) break;
  }

  return roots.map((r) => {
    const magnitude = Math.hypot(r.re, r.im);
    const bound = scaled.reduce((sum, a) => sum * magnitude + Math.abs(a), 0);
    const residual = evalPoly(r);
    if (!Number.isFinite(bound) || !(Math.hypot(residual.re, residual.im) <= 1e-9 * bound)) {
      throw new RangeError('Polynomial did not converge');
    }
    const cleanR = math.complex(cleanZero(r.re * scale), Math.abs(r.im) < 1e-12 * magnitude ? 0 : cleanZero(r.im * scale));
    const dual = formatComplexDual(cleanR, angleUnit);
    return { raw: cleanR, rect: dual.rectText, polar: dual.polarText, isComplex: cleanR.im !== 0 };
  });
}
