import { create, all, type Complex, type Unit } from 'mathjs';
import type { AngleUnit, CalcMode, CustomFormula, ResultDisplay, VariableScope } from './types';

const math = create(all, {
  number: 'number',
  precision: 14,
});

// Postfix ! is compiled directly against the math instance.
const factorial = math.factorial;
math.import({
  factorial: (n: number) => Number.isInteger(n) && n >= 0 && n <= 69 ? factorial(n) : NaN,
}, { override: true });


export function cleanZero(n: number): number {
  return Math.abs(n) < 1e-99 ? 0 : n;
}

export function formatNum(n: number, maxDigits = 10): string {
  const c = cleanZero(n);
  if (!Number.isFinite(c)) return String(c);
  if (Number.isInteger(c) && Math.abs(c) < 1e12) return String(c);
  const abs = Math.abs(c);
  if (abs !== 0 && (abs >= 1e10 || abs < 1e-6)) {
    return c.toExponential(maxDigits - 1).replace(/\.?0+e/, 'e');
  }
  const s = Number(c.toPrecision(maxDigits)).toString();
  return s;
}

export function formatEngineering(n: number): { text: string; latex: string } | undefined {
  const c = cleanZero(n);
  if (!Number.isFinite(c) || c === 0) return { text: '0 × 10^0', latex: '0 \\times 10^{0}' };
  const exp = Math.floor(Math.log10(Math.abs(c)));
  const engExp = Math.floor(exp / 3) * 3;
  const mantissa = c / Math.pow(10, engExp);
  const mStr = formatNum(mantissa, 8);
  return {
    text: `${mStr} × 10^${engExp}`,
    latex: `${mStr} \\times 10^{${engExp}}`,
  };
}

/**
 * Attempt to find a clean exact representation (fraction, pi multiple, or simple radical)
 * for S<=>D toggling like the Casio 991EX.
 */
export function tryExactForm(n: number): { text: string; latex: string } | undefined {
  const c = cleanZero(n);
  if (!Number.isFinite(c) || Number.isInteger(c)) return undefined;

  // 1. Check simple rational p/q (q <= 1000)
  for (let q = 2; q <= 1000; q++) {
    const p = Math.round(c * q);
    if (Math.abs(c - p / q) < 1e-10 && gcd(Math.abs(p), q) === 1) {
      return {
        text: `${p}/${q}`,
        latex: p < 0 ? `-\\frac{${Math.abs(p)}}{${q}}` : `\\frac{${p}}{${q}}`,
      };
    }
  }

  // 2. Check rational multiple of pi: (p/q)*pi
  const piRatio = c / Math.PI;
  for (let q = 1; q <= 36; q++) {
    const p = Math.round(piRatio * q);
    if (p !== 0 && Math.abs(piRatio - p / q) < 1e-10 && gcd(Math.abs(p), q) === 1) {
      const sign = p < 0 ? '-' : '';
      const absP = Math.abs(p);
      if (q === 1) {
        const coef = absP === 1 ? '' : `${absP}`;
        return { text: `${sign}${coef}π`, latex: `${sign}${coef}\\pi` };
      }
      const num = absP === 1 ? '\\pi' : `${absP}\\pi`;
      return {
        text: `${sign}${absP === 1 ? '' : absP}π/${q}`,
        latex: `${sign}\\frac{${num}}{${q}}`,
      };
    }
  }

  // 3. Check simple square root: (p/q)*sqrt(k) for small k
  for (const k of [2, 3, 5, 6, 7, 10, 11, 13, 15]) {
    const r = c / Math.sqrt(k);
    for (let q = 1; q <= 12; q++) {
      const p = Math.round(r * q);
      if (p !== 0 && Math.abs(r - p / q) < 1e-10 && gcd(Math.abs(p), q) === 1) {
        const sign = p < 0 ? '-' : '';
        const absP = Math.abs(p);
        if (q === 1) {
          const coef = absP === 1 ? '' : `${absP}`;
          return { text: `${sign}${coef}√${k}`, latex: `${sign}${coef}\\sqrt{${k}}` };
        }
        const num = absP === 1 ? `\\sqrt{${k}}` : `${absP}\\sqrt{${k}}`;
        return {
          text: `${sign}${absP === 1 ? '' : absP}√${k}/${q}`,
          latex: `${sign}\\frac{${num}}{${q}}`,
        };
      }
    }
  }

  return undefined;
}

export function tryMixedFraction(n: number): { text: string; latex: string } | undefined {
  const c = cleanZero(n);
  if (!Number.isFinite(c) || Number.isInteger(c)) return undefined;
  const sign = c < 0 ? '-' : '';
  const abs = Math.abs(c);
  if (abs < 1) return undefined;
  const whole = Math.floor(abs);
  const rem = abs - whole;
  if (rem < 1e-10) return undefined;
  for (let q = 2; q <= 1000; q++) {
    const p = Math.round(rem * q);
    if (p > 0 && p < q && Math.abs(rem - p / q) < 1e-10 && gcd(p, q) === 1) {
      return {
        text: `${sign}${whole} ${p}/${q}`,
        latex: `${sign}${whole}\\frac{${p}}{${q}}`,
      };
    }
  }
  return undefined;
}

/**
 * Serialize/deserialize VariableScope safely so Complex numbers survive localStorage.
 */
export function serializeScope(scope: VariableScope): string {
  // mathjs values supply their own toJSON, which runs before a JSON replacer.
  return JSON.stringify(scope);
}

export function deserializeScope(raw: string): VariableScope {
  // mathjs 15 declares reviver as a factory, but exports the JSON.parse callback.
  const revive: (key: string, value: unknown) => unknown = math.reviver;
  const parsed = JSON.parse(raw, (key, value) => {
    if (value && typeof value === 'object' && ['Complex', 'Unit', 'DenseMatrix'].includes(value.mathjs)) {
      try {
        return revive(key, value);
      } catch {
        return 0;
      }
    }
    if (value && typeof value === 'object' && '__type' in value) {
      if (value.__type === 'Complex' && typeof value.re === 'number' && typeof value.im === 'number') {
        return math.complex(value.re, value.im);
      }
      if (value.__type === 'Unit' && typeof value.expr === 'string') {
        try {
          return math.unit(value.expr);
        } catch {
          return 0;
        }
      }
    }
    return value;
  });
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return Object.fromEntries(Object.entries(parsed).filter(([name, value]) =>
    /^(Ans|[A-FMxy])$/.test(name) && (Number.isFinite(value) || math.isComplex(value) ||
      math.isUnit(value) || math.isMatrix(value) || Array.isArray(value))));

}

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Split top-level comma arguments respecting parentheses.
 */
export function splitTopLevelArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === ',' && depth === 0) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(inner.slice(start).trim());
  return args;
}

/**
 * Replace `A ∠ B` with `phasor(A, B)` respecting parentheses and operators.
 */
function replacePhasorOperator(expr: string): string {
  let result = expr;
  let idx = result.indexOf('∠');
  while (idx !== -1) {
    // Scan left operand
    let leftStart = idx - 1;
    let depth = 0;
    while (leftStart >= 0) {
      const ch = result[leftStart];
      if (ch === ')' || ch === ']') depth++;
      else if (ch === '(' || ch === '[') {
        if (depth === 0) {
          leftStart++;
          break;
        }
        depth--;
      } else if (depth === 0 && /[+\-*/^,=]/.test(ch)) {
        if (/[eE]/.test(result[leftStart - 1]) && /[0-9.]/.test(result[leftStart - 2])) {
          leftStart--;
          continue;
        }
        // Allow unary minus only at start or after operator
        if (ch === '-' && (leftStart === 0 || /[+\-*/^(,=]/.test(result[leftStart - 1]))) {
          leftStart--;
          continue;
        }
        leftStart++;
        break;
      }
      leftStart--;
    }
    if (leftStart < 0) leftStart = 0;

    // Scan right operand
    let rightEnd = idx + 1;
    depth = 0;
    while (rightEnd < result.length) {
      const ch = result[rightEnd];
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && /[+\-*/^,=]/.test(ch)) {
        const sign = ch === '-' || ch === '+';
        const unary = !result.slice(idx + 1, rightEnd).trim();
        const exponent = /[eE]/.test(result[rightEnd - 1]) && /[0-9.]/.test(result[rightEnd - 2]);
        if (!sign || (!unary && !exponent)) break;
      }
      rightEnd++;
    }

    const leftOp = result.slice(leftStart, idx).trim();
    const rightOp = result.slice(idx + 1, rightEnd).trim();
    if (!leftOp || !rightOp) break;

    const suffix = rightOp.match(/(°|rad)$/i);
    const fn = suffix ? (suffix[1] === '°' ? 'polarDegrees' : 'polarRadians') : 'phasor';
    const angle = suffix ? rightOp.slice(0, suffix.index).trim() : rightOp;
    const replacement = `${fn}(${leftOp}, ${angle})`;
    result = result.slice(0, leftStart) + replacement + result.slice(rightEnd);
    idx = result.indexOf('∠', leftStart + replacement.length);
  }
  return result;
}

class CoordinatePair {
  polar: boolean;
  x: number;
  y: number;

  constructor(polar: boolean, x: number, y: number) {
    this.polar = polar;
    this.x = x;
    this.y = y;
  }
}

function buildScope(
  angleUnit: AngleUnit,
  extraScope: VariableScope,
  formulas: CustomFormula[] = []
): Record<string, unknown> {
  const fromRad = (x: number) => (angleUnit === 'DEG' ? (x * 180) / Math.PI : x);

  // Reduce exact quarter turns before evaluating to avoid sin(π) noise
  // and the large finite approximation that JS returns for tan(π/2).
  const trig = (x: number, fn: 'sin' | 'cos' | 'tan', unit = angleUnit) => {
    if (Math.abs(x) >= (unit === 'DEG' ? 9e9 : 157079632.7)) return NaN;
    const turns = x / (unit === 'DEG' ? 90 : Math.PI / 2);
    if (Number.isInteger(turns)) {
      const i = ((turns % 4) + 4) % 4;
      if (fn === 'tan') return i % 2 ? NaN : 0;
      return [0, 1, 0, -1][(i + (fn === 'cos' ? 1 : 0)) % 4];
    }
    return Math[fn](unit === 'DEG' ? x * Math.PI / 180 : x);
  };

  const scope: Record<string, unknown> = {
    ...extraScope,
    sin: (x: number | Complex) =>
      typeof x === 'number' ? trig(x, 'sin') : math.sin(angleUnit === 'DEG' ? (math.multiply(x, Math.PI / 180) as Complex) : x),
    cos: (x: number | Complex) =>
      typeof x === 'number' ? trig(x, 'cos') : math.cos(angleUnit === 'DEG' ? (math.multiply(x, Math.PI / 180) as Complex) : x),
    tan: (x: number | Complex) =>
      typeof x === 'number' ? trig(x, 'tan') : math.tan(angleUnit === 'DEG' ? (math.multiply(x, Math.PI / 180) as Complex) : x),
    asin: (x: number | Complex) => {
      if (typeof x === 'number' && Math.abs(x) <= 1) return fromRad(Math.asin(x));
      const res = math.asin(x as number);
      return angleUnit === 'DEG' ? math.multiply(res, 180 / Math.PI) : res;
    },
    acos: (x: number | Complex) => {
      if (typeof x === 'number' && Math.abs(x) <= 1) return fromRad(Math.acos(x));
      const res = math.acos(x as number);
      return angleUnit === 'DEG' ? math.multiply(res, 180 / Math.PI) : res;
    },
    atan: (x: number | Complex) => {
      if (typeof x === 'number') return fromRad(Math.atan(x));
      const res = math.atan(x);
      return angleUnit === 'DEG' ? math.multiply(res, 180 / Math.PI) : res;
    },
    ln: (x: number | Complex) => math.log(x as number),
    // Casio LineI uses log(base, value), the reverse of mathjs.
    log: (first: number, value?: number) => value === undefined ? math.log10(first)
      : first > 0 && first !== 1 ? math.log(value, first) : NaN,
    Pol: (x: number, y: number) => {
      if (![x, y].every(Number.isFinite) || (x === 0 && y === 0)) return NaN;
      return new CoordinatePair(true, Math.hypot(x, y), fromRad(Math.atan2(y || 0, x)));
    },
    Rec: (r: number, theta: number) => {
      if (r < 0 || ![r, theta].every(Number.isFinite)) return NaN;
      return new CoordinatePair(false, r * trig(theta, 'cos'), r * trig(theta, 'sin'));
    },
    polarDegrees: (r: number, theta: number) => math.complex(r * trig(theta, 'cos', 'DEG'), r * trig(theta, 'sin', 'DEG')),
    polarRadians: (r: number, theta: number) => math.complex(r * trig(theta, 'cos', 'RAD'), r * trig(theta, 'sin', 'RAD')),
    phasor: (r: number, theta: number) => math.complex(r * trig(theta, 'cos'), r * trig(theta, 'sin')),
    arg: (z: number | Complex) => fromRad(Number(math.arg(z as Complex))),
    Arg: (z: number | Complex) => fromRad(Number(math.arg(z as Complex))),
    conj: (z: number | Complex) => math.conj(z as Complex),
    Conjg: (z: number | Complex) => math.conj(z as Complex),
    re: (z: number | Complex) => (typeof z === 'number' ? z : z.re),
    ReP: (z: number | Complex) => (typeof z === 'number' ? z : z.re),
    im: (z: number | Complex) => (typeof z === 'number' ? 0 : z.im),
    ImP: (z: number | Complex) => (typeof z === 'number' ? 0 : z.im),
    Abs: (z: number | Complex) => math.abs(z as Complex),
    factorial: (n: number) => math.factorial(n),
    nCr: (n: number, k: number) => math.combinations(n, k),
    nPr: (n: number, k: number) => math.permutations(n, k),
  };

  const allParamNames = new Set(formulas.flatMap((f) => f.params));

  for (const f of formulas) {
    if (!f.name || !f.body) continue;
    try {
      const compiled = math.compile(prepareUnitAwareExpr(f.body, allParamNames));
      scope[f.name] = (...args: unknown[]) => {
        if (args.length !== f.params.length) throw new RangeError('Wrong formula argument count');
        const localScope: Record<string, unknown> = { ...scope };
        f.params.forEach((p, idx) => {
          localScope[p] = args[idx] ?? 0;
        });
        return compiled.evaluate(localScope);
      };
    } catch {
      // Ignore invalid formula definitions during scope build
    }
  }

  return scope;
}

function preprocessCalculus(
  expr: string,
  angleUnit: AngleUnit,
  extraScope: VariableScope,
  formulas: CustomFormula[] = []
): string {
  let out = expr;
  const reserved = new Set(formulas.flatMap((f) => f.params));
  const prep = (src: string) => prepareUnitAwareExpr(src, reserved);

  // Handle ∫(expr, [var,] a, b)
  const intPatterns = ['∫(', 'integral('];
  for (const pat of intPatterns) {
    let idx = out.indexOf(pat);
    while (idx !== -1) {
      const start = idx + pat.length;
      let depth = 1;
      let end = start;
      while (end < out.length && depth > 0) {
        if (out[end] === '(') depth++;
        else if (out[end] === ')') depth--;
        end++;
      }
      if (depth !== 0) break;
      const inner = out.slice(start, end - 1);
      const args = splitTopLevelArgs(inner);
      let fnExpr = args[0] ?? '0';
      let varName = 'x';
      let aStr = '0';
      let bStr = '1';
      if (args.length === 3) {
        aStr = args[1];
        bStr = args[2];
      } else if (args.length >= 4) {
        varName = args[1] || 'x';
        aStr = args[2];
        bStr = args[3];
      }
      const scope = buildScope(angleUnit, extraScope, formulas);
      const a = Number(math.evaluate(prep(aStr), scope));
      const b = Number(math.evaluate(prep(bStr), scope));
      const compiled = math.compile(prep(fnExpr));
      const n = 512; // Simpson's rule even intervals
      const h = (b - a) / n;
      let sum = 0;
      for (let i = 0; i <= n; i++) {
        const x = a + i * h;
        const fx = Number(compiled.evaluate({ ...scope, [varName]: x }));
        const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * fx;
      }
      const val = (h / 3) * sum;
      out = out.slice(0, idx) + `(${val})` + out.slice(end);
      idx = out.indexOf(pat);
    }
  }

  // Handle d/dx(expr, [var,] x0)
  const derivPatterns = ['d/dx(', 'deriv('];
  for (const pat of derivPatterns) {
    let idx = out.indexOf(pat);
    while (idx !== -1) {
      const start = idx + pat.length;
      let depth = 1;
      let end = start;
      while (end < out.length && depth > 0) {
        if (out[end] === '(') depth++;
        else if (out[end] === ')') depth--;
        end++;
      }
      if (depth !== 0) break;
      const inner = out.slice(start, end - 1);
      const args = splitTopLevelArgs(inner);
      const fnExpr = args[0] ?? '0';
      let varName = 'x';
      let x0Str = '0';
      if (args.length === 2) {
        x0Str = args[1];
      } else if (args.length >= 3) {
        varName = args[1] || 'x';
        x0Str = args[2];
      }
      const scope = buildScope(angleUnit, extraScope, formulas);
      const x0 = Number(math.evaluate(prep(x0Str), scope));
      const compiled = math.compile(prep(fnExpr));
      // Avoid subtracting almost equal values for smooth functions. Keep the
      // smaller spacing near singularities or for rapidly changing functions.
      const f = (t: number) => Number(compiled.evaluate({ ...scope, [varName]: t }));
      const slope = (h: number) => (8 * (f(x0 + h) - f(x0 - h)) - (f(x0 + 2 * h) - f(x0 - 2 * h))) / (12 * h);
      const fine = slope(1e-6);
      let val = fine;
      if (Math.abs(fine) > 1e-6) {
        try {
          const wide = slope(1e-4);
          if (Math.abs(wide - fine) < 1e-9 * Math.abs(fine)) val = wide;
        } catch { /* wider stencil crosses a domain boundary */ }
      }
      out = out.slice(0, idx) + `(${val})` + out.slice(end);
      idx = out.indexOf(pat);
    }
  }

  // Handle Σ(expr, [var,] start, end)
  const sumPatterns = ['Σ(', 'sum('];
  for (const pat of sumPatterns) {
    let idx = out.indexOf(pat);
    while (idx !== -1) {
      const start = idx + pat.length;
      let depth = 1;
      let end = start;
      while (end < out.length && depth > 0) {
        if (out[end] === '(') depth++;
        else if (out[end] === ')') depth--;
        end++;
      }
      if (depth !== 0) break;
      const inner = out.slice(start, end - 1);
      const args = splitTopLevelArgs(inner);
      if (args.length >= 3) {
        const fnExpr = args[0] ?? '0';
        let varName = 'x';
        let aStr = '1';
        let bStr = '1';
        if (args.length === 3) {
          aStr = args[1];
          bStr = args[2];
        } else {
          varName = args[1] || 'x';
          aStr = args[2];
          bStr = args[3];
        }
        const scope = buildScope(angleUnit, extraScope, formulas);
        const a = Number(math.evaluate(prep(aStr), scope));
        const b = Number(math.evaluate(prep(bStr), scope));
        if (!Number.isInteger(a) || !Number.isInteger(b) || a <= -1e10 || b >= 1e10 || a > b) {
          throw new RangeError('Invalid summation bounds');
        }
        // Bound synchronous work during live preview. Never return a partial sum.
        if (b - a >= 100000) throw new RangeError('Summation exceeds 100000 terms');
        const compiled = math.compile(prep(fnExpr));
        let sum = 0;
        for (let k = a; k <= b; k++) {
          sum += Number(compiled.evaluate({ ...scope, [varName]: k }));
        }
        out = out.slice(0, idx) + `(${sum})` + out.slice(end);
        idx = out.indexOf(pat);
      } else {
        idx = out.indexOf(pat, idx + pat.length);
      }
    }
  }

  return out;
}

const CALC_VAR_SET = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y']);
const CALC_RESERVED_WORDS = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
  'log', 'ln', 'sqrt', 'cbrt', 'abs', 'Abs', 'arg', 'Arg', 'conj', 'Conjg', 're', 'ReP', 'im', 'ImP',
  'nCr', 'nPr', 'gcd', 'lcm', 'mod', 'round', 'factorial', 'integral', 'deriv', 'sum', 'Ans', 'pi',
  'to', 'phasor', 'Pol', 'Rec',
]);

/**
 * Strip Casio fx-991EX complex output directive (▸r∠θ or ▸a+bi) at end of expression.
 */
function stripComplexDirective(raw: string): { expr: string; forcedFormat?: 'rect' | 'polar' } {
  const polarMatch = raw.match(/▸\s*r\s*∠\s*θ\s*$/);
  if (polarMatch) {
    return { expr: raw.slice(0, polarMatch.index).trim(), forcedFormat: 'polar' };
  }
  const rectMatch = raw.match(/▸\s*a\s*\+\s*bi\s*$/);
  if (rectMatch) {
    return { expr: raw.slice(0, rectMatch.index).trim(), forcedFormat: 'rect' };
  }
  return { expr: raw };
}

/**
 * Auto-close trailing unclosed parentheses (Casio fx-991EX p.8 note *3).
 */
function autoCloseParens(expr: string): string {
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') depth++;
    else if (expr[i] === ')' && depth > 0) depth--;
  }
  return depth > 0 ? expr + ')'.repeat(depth) : expr;
}

/**
 * Split adjacent calculator variables like `2Ax` -> `2A*x` or `Bi` -> `B*i`
 * without touching known function names or unit tokens.
 */
function splitImplicitCalcVars(expr: string, extraReserved: ReadonlySet<string> = new Set()): string {
  return expr.replace(/[A-Za-z]+/g, (word, offset: number, full: string) => {
    if (word.length <= 1) return word;
    if (CALC_RESERVED_WORDS.has(word) || extraReserved.has(word)) return word;
    if (full[offset + word.length] === '(') return word;
    // Do not split unit names inside unit('...') calls (e.g. MA -> M*A).
    if (full[offset - 1] === "'" || full[offset + word.length] === "'") return word;
    // Only split if every character is a calc variable or 'i' (imaginary unit)
    const chars = word.split('');
    if (chars.every((ch) => CALC_VAR_SET.has(ch) || ch === 'i')) {
      return chars.join('*');
    }
    return word;
  });
}

/**
 * Detect calculator variables (A, B, C, D, E, F, M, x, y) in appearance order.
 * Handles implicit multiplication like `3A + B`, `2Ax + 3By + C`, and `A + Bi`.
 */
export function detectExpressionVariables(
  rawExpr: string,
  extraReserved: ReadonlySet<string> = new Set()
): string[] {
  const { expr } = stripComplexDirective(rawExpr);
  const found: string[] = [];
  const seen = new Set<string>();
  const addVar = (v: string) => {
    if (CALC_VAR_SET.has(v) && !seen.has(v)) {
      seen.add(v);
      found.push(v);
    }
  };

  // Match identifier runs, skipping scientific notation exponents like 1e-3
  const regex = /[A-Za-z_][A-Za-z0-9_]*/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(expr)) !== null) {
    const word = match[0];
    const start = match.index;
    const afterChar = expr[start + word.length];
    const prevChar = start > 0 ? expr[start - 1] : '';

    // Skip scientific notation `e` / `E` directly after a digit (e.g., 1e-3)
    if ((word === 'e' || word === 'E') && /[0-9.]/.test(prevChar)) continue;
    // Skip function names followed by '(' or reserved words
    if (afterChar === '(' || CALC_RESERVED_WORDS.has(word) || extraReserved.has(word)) continue;

    if (word.length === 1) {
      addVar(word);
    } else if (/^[A-FMxyi]+$/.test(word)) {
      for (const ch of word) addVar(ch);
    }
  }

  return found;
}

/**
 * Numerical Newton-Raphson solver for lhs = rhs (or expr = 0) with respect to `solveVar`.
 * Returns both the solved value and the residual `L - R`.
 */
export function solveNewtonRaphson(
  rawExpr: string,
  initialGuess: number,
  angleUnit: AngleUnit,
  extraScope: VariableScope = {},
  formulas: CustomFormula[] = [],
  solveVar = 'x'
): { variable: string; x: number; iterations: number; residual: number } | { error: string } {
  const { expr: stripped } = stripComplexDirective(rawExpr.trim());
  const trimmed = stripped.trim();
  if (!trimmed) return { error: 'Enter an equation (e.g. x² + B = 0)' };

  const reservedParams = new Set(formulas.flatMap((f) => f.params));
  const detected = detectExpressionVariables(trimmed, reservedParams);
  if (!detected.includes(solveVar) && detected.length === 0) {
    return { error: 'Variable ERROR (no variable in equation)' };
  }

  const parts = trimmed.split('=');
  const lhsRaw = parts[0]?.trim() ?? '';
  const rhsRaw = parts.length >= 2 ? parts.slice(1).join('=').trim() : '0';
  if (!lhsRaw || (parts.length >= 2 && !rhsRaw)) {
    return { error: 'Syntax ERROR in equation' };
  }
  const fExpr = parts.length >= 2 ? `(${lhsRaw}) - (${rhsRaw})` : lhsRaw;

  try {
    const scope = buildScope(angleUnit, extraScope, formulas);
    const prepared = prepareUnitAwareExpr(autoCloseParens(fExpr), reservedParams);
    const compiled = math.compile(prepared);
    const evalF = (val: number): number => {
      const res = compiled.evaluate({ ...scope, [solveVar]: val });
      if (typeof res === 'number') return res;
      if (math.isComplex(res)) {
        const c = res as Complex;
        return Math.abs(c.im) < 1e-8 ? c.re : NaN;
      }
      return Number(res);
    };

    let x = Number.isFinite(initialGuess) ? initialGuess : 1;
    const h = 1e-6;
    for (let iter = 1; iter <= 100; iter++) {
      const fx = evalF(x);
      if (!Number.isFinite(fx)) return { error: 'Math ERROR during iteration' };
      if (Math.abs(fx) < 1e-11) {
        return { variable: solveVar, x: cleanZero(x), iterations: iter, residual: cleanZero(fx) };
      }
      const dfx = (evalF(x + h) - evalF(x - h)) / (2 * h);
      if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-14) {
        // Perturb slightly to escape flat derivative (e.g., x^2 at x=0)
        x += 0.137;
        continue;
      }
      const step = fx / dfx;
      const nextX = x - step;
      if (!Number.isFinite(nextX)) return { error: 'Cannot Solve (try another guess)' };
      if (Math.abs(nextX - x) < 1e-12) {
        const resEnd = evalF(nextX);
        if (Math.abs(resEnd) < 1e-6) {
          return { variable: solveVar, x: cleanZero(nextX), iterations: iter, residual: cleanZero(resEnd) };
        }
        return { error: 'Cannot Solve (try another guess)' };
      }
      x = nextX;
    }
    const finalRes = evalF(x);
    if (Number.isFinite(finalRes) && Math.abs(finalRes) < 1e-5) {
      return { variable: solveVar, x: cleanZero(x), iterations: 100, residual: cleanZero(finalRes) };
    }
    return { error: 'Cannot Solve (try another initial guess)' };
  } catch {
    return { error: 'Syntax ERROR in equation' };
  }
}

/**
 * Convert engineering `j` imaginary notation to mathjs `i` without touching
 * identifiers that contain j (e.g. Conjg, sqrt) or function calls.
 * Examples: `3+j4` -> `3+i*4`, `1+2j` -> `1+2i`, `-j` -> `-i`.
 */
export function replaceImaginaryJ(expr: string): string {
  return expr.replace(/[A-Za-z_][A-Za-z0-9_]*/g, (word, offset: number, full: string) => {
    if (word === 'j' || word === 'J') return 'i';
    if (/^[jJ](?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(word)) {
      const mul = offset > 0 && /[0-9.)]/.test(full[offset - 1]) ? '*' : '';
      return `${mul}i*${word.slice(1)}`;
    }
    return word;
  });
}

export function normalizeOperators(expr: string): string {
  let s = expr
    .replace(/×10\^/g, '*10^')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\(/g, 'sqrt(')
    .replace(/∛\(/g, 'cbrt(')
    .replace(/⁻¹/g, '^(-1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/</g, '∠');

  // The DMS key separates degrees, minutes and seconds. A leading sign
  // applies to the entire angle, including -0°30°.
  s = s.replace(/(\d+)°(\d+(?:\.\d+)?)°(?:(\d+(?:\.\d+)?)°)?/g,
    (_, degrees, minutes, seconds) => `(${degrees}+${minutes}/60+${seconds ?? 0}/3600)°`);
  s = replacePhasorOperator(s).replace(/°/g, '');
  return replaceImaginaryJ(s);
}

/** Electrical and SI unit bases and prefixes supported directly in expressions. */
export const UNIT_BASES = ['V', 'A', 'ohm', 'F', 'H', 'Hz', 'W', 'S', 'Wb', 'T'] as const;
export const UNIT_PREFIXES = ['', 'p', 'n', 'u', 'm', 'k', 'M', 'G'] as const;
const EXTRA_SI_UNITS = ['s', 'm', 'g', 'N', 'J', 'Pa', 'C', 'K', 'rad', 'deg', 'l', 'L', 'mol', 'eV', 'bar'];

export const KNOWN_UNIT_TOKENS: ReadonlySet<string> = new Set([
  ...UNIT_BASES.flatMap((base) => UNIT_PREFIXES.map((p) => p + base)),
  ...EXTRA_SI_UNITS.flatMap((base) => UNIT_PREFIXES.map((p) => p + base)),
]);

// Calculator variables A, F, M are in the default scope and would otherwise shadow
// mathjs units A (ampere), F (farad), MA (megaampere), MF (megafarad).
const SCOPE_SHADOWED_UNITS = new Set(['A', 'F', 'MA', 'MF']);

/**
 * Rewrite contextual unit tokens to `unit('...')` so default calculator variables
 * (A, F, M...) never shadow electrical/SI units in expressions like `1 A` or `1 F`.
 * Variable-only expressions such as `A + 2` are left untouched.
 */
export function protectUnitTokens(expr: string, allowOperatorContext = false): string {
  return expr.replace(/[A-Za-z_][A-Za-z0-9_]*/g, (word, offset: number, full: string) => {
    if (!KNOWN_UNIT_TOKENS.has(word)) return word;
    if (full[offset + word.length] === '(') return word;

    let prev = offset - 1;
    while (prev >= 0 && /\s/.test(full[prev])) prev--;
    const prevChar = prev >= 0 ? full[prev] : '';
    if (/[0-9.)%]/.test(prevChar)) return `unit('${word}')`;
    if (allowOperatorContext && SCOPE_SHADOWED_UNITS.has(word) && /[*/]/.test(prevChar)) {
      return `unit('${word}')`;
    }
    return word;
  });
}

/**
 * Normalize Casio syntax, protect contextual unit tokens from scope shadowing,
 * and split adjacent calculator variables without touching function/param names.
 */
function prepareUnitAwareExpr(expr: string, extraReserved: ReadonlySet<string> = new Set()): string {
  const base = normalizeOperators(expr);
  const firstPass = protectUnitTokens(base);
  // Only apply operator-context protection when the expression already uses
  // a non-shadowed unit (e.g. `V * A`), so `2 * A` still refers to variable A.
  const hasUnitContext =
    firstPass !== base ||
    [...base.matchAll(/\b[A-Za-z_][A-Za-z0-9_]*\b/g)].some(
      (m) => KNOWN_UNIT_TOKENS.has(m[0]) && !SCOPE_SHADOWED_UNITS.has(m[0])
    );
  const unitSafe = hasUnitContext ? protectUnitTokens(firstPass, true) : firstPass;
  return splitImplicitCalcVars(unitSafe, extraReserved);
}

/**
 * Split a top-level `to <unit>` conversion directive from the expression.
 */
export function splitToConversion(expr: string): { lhs: string; target?: string } {
  const re = /\bto\b/gi;
  let match: RegExpExecArray | null;
  let found = -1;
  while ((match = re.exec(expr)) !== null) {
    const before = expr.slice(0, match.index);
    const depth =
      (before.match(/[([{]/g)?.length ?? 0) - (before.match(/[)\]}]/g)?.length ?? 0);
    if (depth === 0) found = match.index;
  }
  if (found === -1) return { lhs: expr };
  return { lhs: expr.slice(0, found).trim(), target: expr.slice(found + 2).trim() };
}

function normalizeUnitName(raw: string): string {
  return raw
    .trim()
    .replace(/µ|μ/g, 'u')
    .replace(/Ω/g, 'ohm')
    .replace(/°/g, 'deg');
}

function mathError(): ResultDisplay {
  return {
    rawValue: null,
    isComplex: false,
    isUnit: false,
    isError: true,
    errorMessage: 'Math ERROR',
    primaryText: 'Math ERROR',
    primaryLatex: '\\text{Math ERROR}',
  };
}

function formatUnitResult(u: Unit): ResultDisplay {
  if (typeof u.value === 'number' && !Number.isFinite(u.value)) return mathError();
  const formatted = u.format({ precision: 8 });
  const parts = formatted.split(' ');
  const numPart = parts[0];
  const unitPart = parts.slice(1).join(' ');
  const safeUnit = unitPart
    .replace(/([{}])/g, '\\$1')
    .replace(/\^([+-]?\d+)/g, '^{$1}');
  return {
    rawValue: u,
    isComplex: false,
    isUnit: true,
    isError: false,
    primaryText: formatted,
    primaryLatex: `${numPart}\\text{ ${safeUnit}}`,
    unitText: formatted,
  };
}

export function formatComplexDual(
  c: Complex,
  angleUnit: AngleUnit
): {
  rectText: string;
  rectLatex: string;
  polarText: string;
  polarLatex: string;
} {
  const re = Math.abs(c.re) <= Number.EPSILON * Math.abs(c.im) ? 0 : cleanZero(c.re);
  const im = Math.abs(c.im) <= Number.EPSILON * Math.abs(c.re) ? 0 : cleanZero(c.im);
  const reStr = formatNum(re, 7);
  const absImStr = formatNum(Math.abs(im), 7);

  let rectText: string;
  let rectLatex: string;
  if (im === 0) {
    rectText = reStr;
    rectLatex = reStr;
  } else if (re === 0) {
    const sign = im < 0 ? '-' : '';
    const coef = absImStr === '1' ? '' : absImStr;
    rectText = `${sign}${coef}i`;
    rectLatex = `${sign}${coef}i`;
  } else {
    const op = im < 0 ? ' - ' : ' + ';
    const coef = absImStr === '1' ? '' : absImStr;
    rectText = `${reStr}${op}${coef}i`;
    rectLatex = `${reStr}${op}${coef}i`;
  }

  const r = Math.hypot(re, im);
  let phi = Math.atan2(im, re);
  if (angleUnit === 'DEG') {
    phi = (phi * 180) / Math.PI;
  }
  const rStr = formatNum(r, 7);
  const phiStr = formatNum(cleanZero(phi), 7);
  const unitSym = angleUnit === 'DEG' ? '°' : ' rad';
  const unitLatex = angleUnit === 'DEG' ? '^\\circ' : '\\text{ rad}';

  return {
    rectText,
    rectLatex,
    polarText: `${rStr} ∠ ${phiStr}${unitSym}`,
    polarLatex: `${rStr} \\angle ${phiStr}${unitLatex}`,
  };
}

/**
 * Compile an expression once for dense numeric sampling (graphing, trace, roots).
 * Returns a fast `(x) => y` evaluator or null if the expression is invalid.
 */
export function compileNumericEvaluator(
  rawExpr: string,
  angleUnit: AngleUnit,
  extraScope: VariableScope = {},
  formulas: CustomFormula[] = []
): ((x: number) => number | null) | null {
  const trimmed = rawExpr.trim();
  if (!trimmed) return null;
  try {
    const closed = autoCloseParens(trimmed);
    const withCalc = preprocessCalculus(closed, angleUnit, extraScope, formulas);
    const normalized = prepareUnitAwareExpr(withCalc, new Set(formulas.flatMap((f) => f.params)));
    const scope = buildScope(angleUnit, extraScope, formulas);
    const compiled = math.compile(normalized);
    return (x: number) => {
      try {
        const res = compiled.evaluate({ ...scope, x });
        if (typeof res === 'number' && Number.isFinite(res)) return res;
        if (math.isComplex(res)) {
          const c = res as Complex;
          if (Math.abs(c.im) < 1e-9 && Number.isFinite(c.re)) return c.re;
        }
      } catch {
        // Undefined / non-numeric at this x (e.g. sqrt of negative).
      }
      return null;
    };
  } catch {
    return null;
  }
}

export function evaluateExpression(
  rawExpr: string,
  angleUnit: AngleUnit,
  mode: CalcMode,
  extraScope: VariableScope = {},
  formulas: CustomFormula[] = []
): ResultDisplay {
  const trimmed = rawExpr.trim();
  if (!trimmed) {
    return {
      rawValue: null,
      isComplex: false,
      isUnit: false,
      isError: false,
      primaryText: '',
      primaryLatex: '',
    };
  }

  try {
    const { expr: withoutDirective, forcedFormat } = stripComplexDirective(trimmed);
    if (!withoutDirective) {
      return {
        rawValue: null,
        isComplex: false,
        isUnit: false,
        isError: true,
        errorMessage: 'Syntax ERROR',
        primaryText: 'Syntax ERROR',
        primaryLatex: '\\text{Syntax ERROR}',
      };
    }
    const { lhs, target } = splitToConversion(withoutDirective);
    const evaluatePrepared = (src: string): unknown => {
      const closed = autoCloseParens(src);
      const withCalc = preprocessCalculus(closed, angleUnit, extraScope, formulas);
      const normalized = prepareUnitAwareExpr(withCalc, new Set(formulas.flatMap((f) => f.params)));
      const scope = buildScope(angleUnit, extraScope, formulas);
      return math.evaluate(normalized, scope);
    };

    if (target !== undefined) {
      const targetName = normalizeUnitName(target);
      if (!lhs || !targetName) {
        return {
          rawValue: null,
          isComplex: false,
          isUnit: false,
          isError: true,
          errorMessage: 'Syntax ERROR: use <value> to <unit>',
          primaryText: 'Syntax ERROR',
          primaryLatex: '\\text{Syntax ERROR}',
        };
      }
      let targetUnit: Unit;
      try {
        targetUnit = math.unit(targetName);
      } catch {
        return {
          rawValue: null,
          isComplex: false,
          isUnit: false,
          isError: true,
          errorMessage: `Syntax ERROR: unknown unit "${target}"`,
          primaryText: 'Syntax ERROR',
          primaryLatex: '\\text{Syntax ERROR}',
        };
      }
      const val = evaluatePrepared(lhs);
      if (!math.isUnit(val) && typeof val !== 'number') {
        return {
          rawValue: null,
          isComplex: false,
          isUnit: false,
          isError: true,
          errorMessage: 'Unit ERROR: expected a value with units',
          primaryText: 'Unit ERROR',
          primaryLatex: '\\text{Unit ERROR}',
        };
      }
      try {
        const source = typeof val === 'number' ? math.unit(val, targetName) : (val as Unit);
        const converted = math.to(source, targetUnit);
        if (math.isUnit(converted)) return formatUnitResult(converted as Unit);
      } catch {
        const srcLabel = math.isUnit(val) ? (val as Unit).formatUnits() : 'value';
        return {
          rawValue: null,
          isComplex: false,
          isUnit: false,
          isError: true,
          errorMessage: `Unit ERROR: cannot convert ${srcLabel} to ${targetName}`,
          primaryText: 'Unit ERROR',
          primaryLatex: '\\text{Unit ERROR}',
        };
      }
    }

    const val = evaluatePrepared(withoutDirective);

    if (val === undefined || val === null || typeof val === 'function') {
      return {
        rawValue: null,
        isComplex: false,
        isUnit: false,
        isError: false,
        primaryText: '',
        primaryLatex: '',
      };
    }

    if (val instanceof CoordinatePair) {
      const { polar, x, y } = val;
      if (!(Math.abs(x) < 1e100 && Math.abs(y) < 1e100)) return mathError();
      const first = (polar ? 'r=' : 'x=') + formatNum(x);
      const second = (polar ? 'θ=' : 'y=') + formatNum(y);
      return {
        rawValue: x, coordinates: { x, y }, isComplex: false, isUnit: false, isError: false,
        primaryText: first + ', ' + second,
        primaryLatex: first + ',\\quad ' + second.replace('θ', '\\theta'),
      };
    }

    // Check Unit
    if (math.isUnit(val)) {
      return formatUnitResult(val as Unit);
    }

    // Check Complex
    if (math.isComplex(val)) {
      const c = val as Complex;
      if (!(Math.abs(c.re) < 1e100 && Math.abs(c.im) < 1e100)) return mathError();
      const hasIm = Math.abs(cleanZero(c.im)) > Number.EPSILON * Math.abs(c.re);
      if (hasIm || mode === 'COMPLEX' || forcedFormat) {
        const dual = formatComplexDual(c, angleUnit);
        const primaryPolar = forcedFormat === 'polar';
        return {
          rawValue: c,
          isComplex: true,
          isUnit: false,
          isError: false,
          primaryText: primaryPolar ? dual.polarText : dual.rectText,
          primaryLatex: primaryPolar ? dual.polarLatex : dual.rectLatex,
          rectText: dual.rectText,
          rectLatex: dual.rectLatex,
          polarText: dual.polarText,
          polarLatex: dual.polarLatex,
          forcedComplexFormat: forcedFormat,
        };
      }
      // Purely real complex in non-complex mode
      const num = cleanZero(c.re);
      const exact = tryExactForm(num);
      const mixed = tryMixedFraction(num);
      const eng = formatEngineering(num);
      const text = formatNum(num);
      return {
        rawValue: num,
        isComplex: false,
        isUnit: false,
        isError: false,
        primaryText: text,
        primaryLatex: text,
        exactText: exact?.text,
        exactLatex: exact?.latex,
        mixedText: mixed?.text,
        mixedLatex: mixed?.latex,
        engText: eng?.text,
        engLatex: eng?.latex,
      };
    }

    // Check Real Number
    if (typeof val === 'number') {
      if (!Number.isFinite(val) || Math.abs(val) >= 1e100) return mathError();
      const num = cleanZero(val);
      if (forcedFormat) {
        const dual = formatComplexDual(math.complex(num, 0), angleUnit);
        const primaryPolar = forcedFormat === 'polar';
        return {
          rawValue: num,
          isComplex: true,
          isUnit: false,
          isError: false,
          primaryText: primaryPolar ? dual.polarText : dual.rectText,
          primaryLatex: primaryPolar ? dual.polarLatex : dual.rectLatex,
          rectText: dual.rectText,
          rectLatex: dual.rectLatex,
          polarText: dual.polarText,
          polarLatex: dual.polarLatex,
          forcedComplexFormat: forcedFormat,
        };
      }
      const exact = tryExactForm(num);
      const mixed = tryMixedFraction(num);
      const eng = formatEngineering(num);
      const text = formatNum(num);
      return {
        rawValue: num,
        isComplex: false,
        isUnit: false,
        isError: false,
        primaryText: text,
        primaryLatex: text,
        exactText: exact?.text,
        exactLatex: exact?.latex,
        mixedText: mixed?.text,
        mixedLatex: mixed?.latex,
        engText: eng?.text,
        engLatex: eng?.latex,
      };
    }

    // Matrix or Array or other
    const str = math.format(val, { precision: 7 });
    return {
      rawValue: val,
      isComplex: false,
      isUnit: false,
      isError: false,
      primaryText: str,
      primaryLatex: `\\text{${str}}`,
    };
  } catch (err) {
    if (err instanceof RangeError) return mathError();
    const msg = err instanceof Error ? err.message : 'Syntax ERROR';
    return {
      rawValue: null,
      isComplex: false,
      isUnit: false,
      isError: true,
      errorMessage: msg.includes('Undefined symbol') ? msg : 'Syntax ERROR',
      primaryText: 'Syntax ERROR',
      primaryLatex: '\\text{Syntax ERROR}',
    };
  }
}

export { math };
