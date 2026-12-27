import { type Complex } from 'mathjs';
import type { BaseNOptnAction } from './baseNEngine';
import { cleanZero, formatComplexDual, formatNum, math, replaceImaginaryJ } from './mathEngine';
import { parseCellToComplex, formatMatrixResult, type MatrixResultCell } from './solvers';
import type { AngleUnit } from './types';

/* -------------------------------------------------------------------------- */
/*                               Shared Types                                 */
/* -------------------------------------------------------------------------- */

export type MatrixSlot = 'MatA' | 'MatB' | 'MatC' | 'MatD';
export type MatrixVarName = MatrixSlot | 'MatAns';

export interface StoredMatrix {
  rows: number;
  cols: number;
  cells: string[][];
}

export type MatrixBank = Record<MatrixSlot, StoredMatrix>;

export type VectorSlot = 'VctA' | 'VctB' | 'VctC' | 'VctD';
export type VectorVarName = VectorSlot | 'VctAns';

export interface StoredVector {
  dim: 2 | 3;
  cells: string[];
}

export type VectorBank = Record<VectorSlot, StoredVector>;

export type MatrixOptnAction =
  | { type: 'DEFINE' }
  | { type: 'EDIT' }
  | { type: 'INSERT'; token: string }
  | { type: 'SOLVE_AXB' };

export type VectorOptnAction =
  | { type: 'DEFINE' }
  | { type: 'EDIT' }
  | { type: 'INSERT'; token: string };

export interface ModeBridgeHandlers {
  insert?: (token: string) => boolean;
  ac?: () => boolean;
  eval?: () => boolean;
  del?: () => boolean;
  matrixOptn?: (action: MatrixOptnAction) => void;
  vectorOptn?: (action: VectorOptnAction) => void;
  baseNOptn?: (action: BaseNOptnAction) => void;
}

/* -------------------------------------------------------------------------- */
/*                           Helpers / Conversions                            */
/* -------------------------------------------------------------------------- */

function toComplex(v: unknown): Complex {
  if (math.isComplex(v)) return v as Complex;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('Math ERROR');
    return math.complex(cleanZero(v), 0);
  }
  throw new Error('Math ERROR');
}

function complexIsFinite(c: Complex): boolean {
  return Number.isFinite(c.re) && Number.isFinite(c.im);
}

function cleanComplex(c: Complex): Complex {
  return math.complex(cleanZero(c.re), cleanZero(c.im));
}

function complexAbs(c: Complex): number {
  return Math.hypot(c.re, c.im);
}

function complexIsZero(c: Complex): boolean {
  return c.re === 0 && c.im === 0;
}

function matToComplex2D(mat: unknown): Complex[][] {
  const arr = (math.isMatrix(mat) ? mat.toArray() : mat) as unknown[];
  const rows = Array.isArray(arr[0]) ? (arr as unknown[][]) : [arr];
  return rows.map((row) => row.map((entry) => cleanComplex(toComplex(entry))));
}

// Keep full precision in answer memory. Display text is rounded independently.
export function storedCell(real: number, imag: number) {
  if (!Number.isFinite(real) || !Number.isFinite(imag)) throw new Error('Math ERROR: overflow');
  return imag === 0 ? String(real) : real + (imag > 0 ? '+' : '') + imag + 'i';
}

export function complexGridToStored(data: Complex[][]): StoredMatrix {
  const cells = data.map(row => row.map(c => storedCell(c.re, c.im)));
  return { rows: cells.length, cols: cells[0]?.length ?? 0, cells };
}

export function scaledSystem(data: Complex[][]) {
  const scales = data.map(row => Math.max(...row.map(complexAbs)) || 1);
  const normalized = data.map((row, i) =>
    row.map(z => math.complex(z.re / scales[i], z.im / scales[i])));
  const determinant = toComplex(math.det(math.matrix(normalized)));
  const singular = !complexIsFinite(determinant) || complexAbs(determinant) <= Number.EPSILON * data.length;
  return { normalized, scales, singular };
}

export function formatSingleComplexCell(c: Complex, angleUnit: AngleUnit): MatrixResultCell {
  const cleaned = cleanComplex(c);
  const dual = formatComplexDual(cleaned, angleUnit);
  const hasIm = cleaned.im !== 0;
  if (!hasIm) {
    const n = cleanZero(cleaned.re);
    return {
      rect: formatNum(n, 8),
      polar: `${formatNum(Math.abs(n), 8)} ∠ ${n < 0 ? (angleUnit === 'DEG' ? '180°' : '3.1416 rad') : angleUnit === 'DEG' ? '0°' : '0 rad'}`,
      isComplex: false,
    };
  }
  return {
    rect: dual.rectText,
    polar: dual.polarText,
    isComplex: true,
  };
}

export function parseRealCell(cell: string, angleUnit: AngleUnit): number {
  const c = parseCellToComplex(cell, angleUnit);
  if (Math.abs(c.im) > 1e-10) {
    throw new Error(`Argument ERROR: complex entry "${cell}" not allowed in Vector Mode`);
  }
  if (!Number.isFinite(c.re)) {
    throw new Error(`Math ERROR: invalid entry "${cell}"`);
  }
  return cleanZero(c.re);
}

/* -------------------------------------------------------------------------- */
/*                       Matrix Expression Evaluator                          */
/* -------------------------------------------------------------------------- */

interface MatValue {
  kind: 'matrix';
  rows: number;
  cols: number;
  data: Complex[][];
}

interface MatScalar {
  kind: 'scalar';
  value: Complex;
}

type MatItem = MatValue | MatScalar;

export type MatrixEvalOutcome =
  | {
      kind: 'matrix';
      rows: number;
      cols: number;
      raw: Complex[][];
      grid: MatrixResultCell[][];
      hasComplex: boolean;
      stored: StoredMatrix;
    }
  | {
      kind: 'scalar';
      raw: Complex;
      cell: MatrixResultCell;
    };

type MatTokType = 'num' | 'ident' | 'op' | 'postfix' | 'lparen' | 'rparen' | 'comma' | 'eof';

interface MatTok {
  type: MatTokType;
  value: string;
}

const MAT_VARS = new Set(['mata', 'matb', 'matc', 'matd', 'matans']);
const MAT_FUNCS = new Set(['det', 'trn', 'ctrn', 'identity', 'abs']);
const MAT_CONSTS = new Set(['pi', 'e', 'i']);

function tokenizeMatrix(raw: string): MatTok[] {
  const s = replaceImaginaryJ(
    raw
      .replace(/×10\^/g, '*10^')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/</g, '∠')
      .replace(/°/g, '')
  );

  const tokens: MatTok[] = [];
  let idx = 0;

  while (idx < s.length) {
    const ch = s[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }

    // Number literal (including optional scientific notation like 1e-3 or 2.5E+2)
    if (/[0-9.]/.test(ch)) {
      const start = idx;
      let sawDot = false;
      while (idx < s.length && (/[0-9]/.test(s[idx]) || (s[idx] === '.' && !sawDot))) {
        if (s[idx] === '.') sawDot = true;
        idx++;
      }
      if (idx < s.length && (s[idx] === 'e' || s[idx] === 'E')) {
        const expStart = idx;
        let look = idx + 1;
        if (look < s.length && (s[look] === '+' || s[look] === '-')) look++;
        if (look < s.length && /[0-9]/.test(s[look])) {
          while (look < s.length && /[0-9]/.test(s[look])) look++;
          idx = look;
        } else {
          idx = expStart;
        }
      }
      const val = s.slice(start, idx);
      if (val === '.') throw new Error('Syntax ERROR');
      tokens.push({ type: 'num', value: val });
      continue;
    }

    // Unicode postfix operators
    if (s.startsWith('⁻¹', idx)) {
      tokens.push({ type: 'postfix', value: '⁻¹' });
      idx += 2;
      continue;
    }
    if (ch === '²' || ch === '³' || ch === 'ᵀ' || ch === 'ᴴ') {
      tokens.push({ type: 'postfix', value: ch });
      idx++;
      continue;
    }

    // Identifier
    if (/[a-zA-Z_]/.test(ch)) {
      const start = idx;
      while (idx < s.length && /[a-zA-Z0-9_]/.test(s[idx])) idx++;
      tokens.push({ type: 'ident', value: s.slice(start, idx) });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      idx++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      idx++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      idx++;
      continue;
    }
    if (/[+\-*/^∠]/.test(ch)) {
      tokens.push({ type: 'op', value: ch });
      idx++;
      continue;
    }

    throw new Error(`Syntax ERROR: unexpected "${ch}"`);
  }

  // Insert implicit multiplication tokens matching fx-991EX
  const withImplicit: MatTok[] = [];
  const isValueEnd = (t: MatTok) =>
    t.type === 'num' ||
    t.type === 'rparen' ||
    t.type === 'postfix' ||
    (t.type === 'ident' && (MAT_VARS.has(t.value.toLowerCase()) || MAT_CONSTS.has(t.value.toLowerCase())));

  const isValueStart = (t: MatTok) =>
    t.type === 'lparen' ||
    t.type === 'num' ||
    (t.type === 'ident' &&
      (MAT_VARS.has(t.value.toLowerCase()) ||
        MAT_FUNCS.has(t.value.toLowerCase()) ||
        MAT_CONSTS.has(t.value.toLowerCase())));

  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    if (withImplicit.length > 0) {
      const prev = withImplicit[withImplicit.length - 1];
      if (isValueEnd(prev) && isValueStart(cur)) {
        withImplicit.push({ type: 'op', value: '*' });
      }
    }
    withImplicit.push(cur);
  }

  withImplicit.push({ type: 'eof', value: '' });
  return withImplicit;
}

export function evaluateMatrixExpression(
  rawExpr: string,
  bank: MatrixBank,
  matAns: StoredMatrix | null,
  angleUnit: AngleUnit
): MatrixEvalOutcome {
  const trimmed = rawExpr.trim();
  if (!trimmed) throw new Error('Syntax ERROR: empty expression');

  const toRad = (x: number) => (angleUnit === 'DEG' ? (x * Math.PI) / 180 : x);
  const tokens = tokenizeMatrix(trimmed);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const loadMatrixVar = (lowerName: string): MatValue => {
    const slotMap: Record<string, StoredMatrix | null> = {
      mata: bank.MatA,
      matb: bank.MatB,
      matc: bank.MatC,
      matd: bank.MatD,
      matans: matAns,
    };
    const labelMap: Record<string, string> = {
      mata: 'MatA',
      matb: 'MatB',
      matc: 'MatC',
      matd: 'MatD',
      matans: 'MatAns',
    };
    const stored = slotMap[lowerName];
    if (!stored) {
      throw new Error(`Dimension ERROR: ${labelMap[lowerName]} is undefined`);
    }
    const data = stored.cells.map((row) =>
      row.map((c) => {
        const parsed = parseCellToComplex(c, angleUnit);
        if (!complexIsFinite(parsed)) throw new Error('Math ERROR');
        return parsed;
      })
    );
    return {
      kind: 'matrix',
      rows: stored.rows,
      cols: stored.cols,
      data,
    };
  };

  const applyMatrixInverse = (m: MatValue): MatValue => {
    if (m.rows !== m.cols) {
      throw new Error(`Dimension ERROR: inverse requires square matrix (${m.rows}×${m.cols})`);
    }
    const A = math.matrix(m.data);
    if (scaledSystem(m.data).singular) {
      throw new Error('Math ERROR: singular matrix (det = 0)');
    }
    const invArr = matToComplex2D(math.inv(A));
    for (const row of invArr) {
      for (const c of row) {
        if (!complexIsFinite(c)) throw new Error('Math ERROR: singular matrix');
      }
    }
    return { kind: 'matrix', rows: m.rows, cols: m.cols, data: invArr };
  };

  const applyMatrixPowerInt = (m: MatValue, n: number): MatValue => {
    if (m.rows !== m.cols) {
      throw new Error(`Dimension ERROR: power requires square matrix (${m.rows}×${m.cols})`);
    }
    if (n === -1) return applyMatrixInverse(m);
    if (n === 2) {
      const A = math.matrix(m.data);
      const res = matToComplex2D(math.multiply(A, A));
      return { kind: 'matrix', rows: m.rows, cols: m.cols, data: res };
    }
    if (n === 3) {
      const A = math.matrix(m.data);
      const res = matToComplex2D(math.multiply(math.multiply(A, A), A));
      return { kind: 'matrix', rows: m.rows, cols: m.cols, data: res };
    }
    throw new Error('Argument ERROR: matrix power supports only ⁻¹, ², ³');
  };

  const parseExpr = (): MatItem => parseAddSub();

  const parseAddSub = (): MatItem => {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      const right = parseMulDiv();
      if (left.kind === 'scalar' && right.kind === 'scalar') {
        const res =
          op === '+'
            ? math.add(left.value, right.value)
            : math.subtract(left.value, right.value);
        left = { kind: 'scalar', value: cleanComplex(toComplex(res)) };
      } else if (left.kind === 'matrix' && right.kind === 'matrix') {
        if (left.rows !== right.rows || left.cols !== right.cols) {
          throw new Error(
            `Dimension ERROR: cannot ${op === '+' ? 'add' : 'subtract'} (${left.rows}×${left.cols}) and (${right.rows}×${right.cols})`
          );
        }
        const res =
          op === '+'
            ? math.add(math.matrix(left.data), math.matrix(right.data))
            : math.subtract(math.matrix(left.data), math.matrix(right.data));
        left = { kind: 'matrix', rows: left.rows, cols: left.cols, data: matToComplex2D(res) };
      } else {
        throw new Error('Dimension ERROR: cannot add/subtract scalar and matrix');
      }
    }
    return left;
  };

  const parseMulDiv = (): MatItem => {
    let left = parseUnary();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = next().value;
      const right = parseUnary();

      if (op === '*') {
        if (left.kind === 'scalar' && right.kind === 'scalar') {
          left = {
            kind: 'scalar',
            value: cleanComplex(toComplex(math.multiply(left.value, right.value))),
          };
        } else if (left.kind === 'scalar' && right.kind === 'matrix') {
          const data = right.data.map((row) =>
            row.map((c) => cleanComplex(toComplex(math.multiply(left.kind === 'scalar' ? left.value : 1, c))))
          );
          left = { kind: 'matrix', rows: right.rows, cols: right.cols, data };
        } else if (left.kind === 'matrix' && right.kind === 'scalar') {
          const data = left.data.map((row) =>
            row.map((c) => cleanComplex(toComplex(math.multiply(c, right.kind === 'scalar' ? right.value : 1))))
          );
          left = { kind: 'matrix', rows: left.rows, cols: left.cols, data };
        } else if (left.kind === 'matrix' && right.kind === 'matrix') {
          if (left.cols !== right.rows) {
            throw new Error(
              `Dimension ERROR: cannot multiply (${left.rows}×${left.cols}) × (${right.rows}×${right.cols})`
            );
          }
          const res = math.multiply(math.matrix(left.data), math.matrix(right.data));
          left = { kind: 'matrix', rows: left.rows, cols: right.cols, data: matToComplex2D(res) };
        }
      } else {
        // Division
        if (right.kind === 'matrix') {
          throw new Error('Dimension ERROR: cannot divide by a matrix (use × Mat⁻¹)');
        }
        if (complexIsZero(right.value)) {
          throw new Error('Math ERROR: division by zero');
        }
        if (left.kind === 'scalar') {
          left = {
            kind: 'scalar',
            value: cleanComplex(toComplex(math.divide(left.value, right.value))),
          };
        } else {
          const data = left.data.map((row) =>
            row.map((c) => cleanComplex(toComplex(math.divide(c, right.value))))
          );
          left = { kind: 'matrix', rows: left.rows, cols: left.cols, data };
        }
      }
    }
    return left;
  };

  const parseUnary = (): MatItem => {
    if (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      const operand = parseUnary();
      if (op === '+') return operand;
      if (operand.kind === 'scalar') {
        return { kind: 'scalar', value: cleanComplex(math.complex(-operand.value.re, -operand.value.im)) };
      }
      return {
        kind: 'matrix',
        rows: operand.rows,
        cols: operand.cols,
        data: operand.data.map((row) => row.map((c) => cleanComplex(math.complex(-c.re, -c.im)))),
      };
    }
    return parsePhasor();
  };

  const parsePhasor = (): MatItem => {
    const left = parsePostfix();
    if (peek().type === 'op' && peek().value === '∠') {
      next();
      const right = parseUnary();
      if (left.kind !== 'scalar' || right.kind !== 'scalar') {
        throw new Error('Argument ERROR: phasor ∠ requires scalar operands');
      }
      if (Math.abs(left.value.im) > 1e-10 || Math.abs(right.value.im) > 1e-10) {
        throw new Error('Argument ERROR: phasor ∠ requires real magnitude and angle');
      }
      return {
        kind: 'scalar',
        value: cleanComplex(math.complex({ r: left.value.re, phi: toRad(right.value.re) })),
      };
    }
    return left;
  };

  const parsePostfix = (): MatItem => {
    let val = parsePrimary();
    while (true) {
      const t = peek();
      if (t.type === 'postfix') {
        next();
        if (t.value === '⁻¹') {
          if (val.kind === 'matrix') {
            val = applyMatrixInverse(val);
          } else {
            if (complexIsZero(val.value)) throw new Error('Math ERROR: division by zero');
            val = { kind: 'scalar', value: cleanComplex(toComplex(math.divide(1, val.value))) };
          }
        } else if (t.value === '²') {
          if (val.kind === 'matrix') {
            val = applyMatrixPowerInt(val, 2);
          } else {
            val = { kind: 'scalar', value: cleanComplex(toComplex(math.multiply(val.value, val.value))) };
          }
        } else if (t.value === '³') {
          if (val.kind === 'matrix') {
            val = applyMatrixPowerInt(val, 3);
          } else {
            const sq = math.multiply(val.value, val.value);
            val = { kind: 'scalar', value: cleanComplex(toComplex(math.multiply(sq, val.value))) };
          }
        } else if (t.value === 'ᵀ') {
          if (val.kind !== 'matrix') throw new Error('Argument ERROR: transpose requires a matrix');
          val = {
            kind: 'matrix',
            rows: val.cols,
            cols: val.rows,
            data: matToComplex2D(math.transpose(math.matrix(val.data))),
          };
        } else if (t.value === 'ᴴ') {
          if (val.kind !== 'matrix') throw new Error('Argument ERROR: conjugate transpose requires a matrix');
          val = {
            kind: 'matrix',
            rows: val.cols,
            cols: val.rows,
            data: matToComplex2D(math.ctranspose(math.matrix(val.data))),
          };
        }
      } else if (t.type === 'op' && t.value === '^') {
        next();
        const exp = parseUnary();
        if (exp.kind !== 'scalar') {
          throw new Error('Argument ERROR: exponent must be a scalar');
        }
        if (val.kind === 'matrix') {
          if (Math.abs(exp.value.im) > 1e-10 || !Number.isInteger(exp.value.re)) {
            throw new Error('Argument ERROR: matrix power supports only ⁻¹, ², ³');
          }
          val = applyMatrixPowerInt(val, exp.value.re);
        } else {
          val = {
            kind: 'scalar',
            value: cleanComplex(toComplex(math.pow(val.value, exp.value))),
          };
        }
      } else {
        break;
      }
    }
    return val;
  };

  const parsePrimary = (): MatItem => {
    const t = peek();
    if (t.type === 'num') {
      next();
      const n = Number(t.value);
      if (!Number.isFinite(n)) throw new Error('Math ERROR');
      return { kind: 'scalar', value: math.complex(n, 0) };
    }

    if (t.type === 'lparen') {
      next();
      const inner = parseExpr();
      if (peek().type === 'rparen') next();
      else if (peek().type !== 'eof') throw new Error('Syntax ERROR: missing ")"');
      return inner;
    }

    if (t.type === 'ident') {
      const name = next().value;
      const lower = name.toLowerCase();

      if (MAT_CONSTS.has(lower)) {
        if (lower === 'i') return { kind: 'scalar', value: math.complex(0, 1) };
        if (lower === 'pi') return { kind: 'scalar', value: math.complex(Math.PI, 0) };
        return { kind: 'scalar', value: math.complex(Math.E, 0) };
      }

      if (MAT_VARS.has(lower)) {
        return loadMatrixVar(lower);
      }

      if (MAT_FUNCS.has(lower)) {
        if (peek().type !== 'lparen') throw new Error(`Syntax ERROR: expected "(" after ${name}`);
        next(); // consume '('
        const args: MatItem[] = [];
        if (peek().type !== 'rparen' && peek().type !== 'eof') {
          args.push(parseExpr());
          while (peek().type === 'comma') {
            next();
            args.push(parseExpr());
          }
        }
        if (peek().type === 'rparen') next();
        else if (peek().type !== 'eof') throw new Error(`Syntax ERROR: missing ")" for ${name}`);

        if (lower === 'det') {
          if (args.length !== 1) throw new Error('Argument ERROR: Det requires 1 argument');
          const arg = args[0];
          if (arg.kind !== 'matrix') throw new Error('Argument ERROR: Det requires a matrix');
          if (arg.rows !== arg.cols) {
            throw new Error(`Dimension ERROR: Det requires square matrix (${arg.rows}×${arg.cols})`);
          }
          const d = cleanComplex(toComplex(math.det(math.matrix(arg.data))));
          if (!complexIsFinite(d)) throw new Error('Math ERROR');
          return { kind: 'scalar', value: d };
        }

        if (lower === 'trn') {
          if (args.length !== 1) throw new Error('Argument ERROR: Trn requires 1 argument');
          const arg = args[0];
          if (arg.kind !== 'matrix') throw new Error('Argument ERROR: Trn requires a matrix');
          return {
            kind: 'matrix',
            rows: arg.cols,
            cols: arg.rows,
            data: matToComplex2D(math.transpose(math.matrix(arg.data))),
          };
        }

        if (lower === 'ctrn') {
          if (args.length !== 1) throw new Error('Argument ERROR: CTrn requires 1 argument');
          const arg = args[0];
          if (arg.kind !== 'matrix') throw new Error('Argument ERROR: CTrn requires a matrix');
          return {
            kind: 'matrix',
            rows: arg.cols,
            cols: arg.rows,
            data: matToComplex2D(math.ctranspose(math.matrix(arg.data))),
          };
        }

        if (lower === 'identity') {
          if (args.length !== 1) throw new Error('Argument ERROR: Identity requires 1 argument');
          const arg = args[0];
          if (arg.kind !== 'scalar' || Math.abs(arg.value.im) > 1e-10) {
            throw new Error('Argument ERROR: Identity(n) requires integer n from 1 to 4');
          }
          const n = arg.value.re;
          if (!Number.isInteger(n) || n < 1 || n > 4) {
            throw new Error('Argument ERROR: Identity(n) requires integer 1 ≤ n ≤ 4');
          }
          const idMat = math.identity(n);
          return {
            kind: 'matrix',
            rows: n,
            cols: n,
            data: matToComplex2D(idMat),
          };
        }

        if (lower === 'abs') {
          if (args.length !== 1) throw new Error('Argument ERROR: Abs requires 1 argument');
          const arg = args[0];
          if (arg.kind === 'scalar') {
            return { kind: 'scalar', value: math.complex(cleanZero(complexAbs(arg.value)), 0) };
          }
          const data = arg.data.map((row) =>
            row.map((c) => math.complex(cleanZero(complexAbs(c)), 0))
          );
          return { kind: 'matrix', rows: arg.rows, cols: arg.cols, data };
        }
      }

      throw new Error(`Syntax ERROR: unknown symbol "${name}"`);
    }

    throw new Error('Syntax ERROR');
  };

  const result = parseExpr();
  if (peek().type !== 'eof') {
    throw new Error(`Syntax ERROR: unexpected "${peek().value}"`);
  }

  if (result.kind === 'scalar') {
    return {
      kind: 'scalar',
      raw: result.value,
      cell: formatSingleComplexCell(result.value, angleUnit),
    };
  }

  const grid = formatMatrixResult(math.matrix(result.data), angleUnit);
  const hasComplex = grid.some((row) => row.some((c) => c.isComplex));
  return {
    kind: 'matrix',
    rows: result.rows,
    cols: result.cols,
    raw: result.data,
    grid,
    hasComplex,
    stored: complexGridToStored(result.data),
  };
}

/* -------------------------------------------------------------------------- */
/*                       Vector Expression Evaluator                          */
/* -------------------------------------------------------------------------- */

interface VecValue {
  kind: 'vector';
  dim: 2 | 3;
  data: number[];
}

interface VecScalar {
  kind: 'scalar';
  value: number;
}

type VecItem = VecValue | VecScalar;

export type VectorEvalOutcome =
  | {
      kind: 'vector';
      dim: 2 | 3;
      raw: number[];
      formatted: string[];
      stored: StoredVector;
      polar2D?: { r: string; theta: string };
    }
  | {
      kind: 'scalar';
      raw: number;
      formatted: string;
      isAngle?: boolean;
    };

type VecTokType = 'num' | 'ident' | 'op' | 'postfix' | 'lparen' | 'rparen' | 'comma' | 'eof';

interface VecTok {
  type: VecTokType;
  value: string;
}

const VCT_VARS = new Set(['vcta', 'vctb', 'vctc', 'vctd', 'vctans']);
const VCT_FUNCS = new Set(['abs', 'angle', 'unitv', 'dot', 'cross']);
const VCT_CONSTS = new Set(['pi', 'e']);

function tokenizeVector(raw: string): VecTok[] {
  const s = raw
    .replace(/×10\^/g, '*10^')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/•/g, '·')
    .replace(/π/g, 'pi');

  const tokens: VecTok[] = [];
  let idx = 0;

  while (idx < s.length) {
    const ch = s[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = idx;
      let sawDot = false;
      while (idx < s.length && (/[0-9]/.test(s[idx]) || (s[idx] === '.' && !sawDot))) {
        if (s[idx] === '.') sawDot = true;
        idx++;
      }
      if (idx < s.length && (s[idx] === 'e' || s[idx] === 'E')) {
        const expStart = idx;
        let look = idx + 1;
        if (look < s.length && (s[look] === '+' || s[look] === '-')) look++;
        if (look < s.length && /[0-9]/.test(s[look])) {
          while (look < s.length && /[0-9]/.test(s[look])) look++;
          idx = look;
        } else {
          idx = expStart;
        }
      }
      const val = s.slice(start, idx);
      if (val === '.') throw new Error('Syntax ERROR');
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (s.startsWith('⁻¹', idx)) {
      tokens.push({ type: 'postfix', value: '⁻¹' });
      idx += 2;
      continue;
    }
    if (ch === '²' || ch === '³') {
      tokens.push({ type: 'postfix', value: ch });
      idx++;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const start = idx;
      while (idx < s.length && /[a-zA-Z0-9_]/.test(s[idx])) idx++;
      tokens.push({ type: 'ident', value: s.slice(start, idx) });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      idx++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      idx++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      idx++;
      continue;
    }
    if (/[+\-*/^·]/.test(ch)) {
      tokens.push({ type: 'op', value: ch });
      idx++;
      continue;
    }

    throw new Error(`Syntax ERROR: unexpected "${ch}"`);
  }

  const withImplicit: VecTok[] = [];
  const isValueEnd = (t: VecTok) =>
    t.type === 'num' ||
    t.type === 'rparen' ||
    t.type === 'postfix' ||
    (t.type === 'ident' && (VCT_VARS.has(t.value.toLowerCase()) || VCT_CONSTS.has(t.value.toLowerCase())));

  const isValueStart = (t: VecTok) =>
    t.type === 'lparen' ||
    t.type === 'num' ||
    (t.type === 'ident' &&
      (VCT_VARS.has(t.value.toLowerCase()) ||
        VCT_FUNCS.has(t.value.toLowerCase()) ||
        VCT_CONSTS.has(t.value.toLowerCase())));

  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    if (withImplicit.length > 0) {
      const prev = withImplicit[withImplicit.length - 1];
      if (isValueEnd(prev) && isValueStart(cur)) {
        withImplicit.push({ type: 'op', value: '*' });
      }
    }
    withImplicit.push(cur);
  }

  withImplicit.push({ type: 'eof', value: '' });
  return withImplicit;
}

export function evaluateVectorExpression(
  rawExpr: string,
  bank: VectorBank,
  vctAns: StoredVector | null,
  angleUnit: AngleUnit
): VectorEvalOutcome {
  const trimmed = rawExpr.trim();
  if (!trimmed) throw new Error('Syntax ERROR: empty expression');

  const tokens = tokenizeVector(trimmed);
  let pos = 0;
  let lastWasAngle = false;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const loadVectorVar = (lowerName: string): VecValue => {
    const slotMap: Record<string, StoredVector | null> = {
      vcta: bank.VctA,
      vctb: bank.VctB,
      vctc: bank.VctC,
      vctd: bank.VctD,
      vctans: vctAns,
    };
    const labelMap: Record<string, string> = {
      vcta: 'VctA',
      vctb: 'VctB',
      vctc: 'VctC',
      vctd: 'VctD',
      vctans: 'VctAns',
    };
    const stored = slotMap[lowerName];
    if (!stored) {
      throw new Error(`Dimension ERROR: ${labelMap[lowerName]} is undefined`);
    }
    const data = stored.cells.slice(0, stored.dim).map((c) => parseRealCell(c, angleUnit));
    return { kind: 'vector', dim: stored.dim, data };
  };

  const computeDot = (a: VecValue, b: VecValue): number => {
    if (a.dim !== b.dim) {
      throw new Error(`Dimension ERROR: dot product requires matching dimensions (${a.dim}D · ${b.dim}D)`);
    }
    return cleanZero(Number(math.dot(a.data, b.data)));
  };

  const computeCross = (a: VecValue, b: VecValue): VecValue => {
    if (a.dim !== b.dim) {
      throw new Error(`Dimension ERROR: cross product requires matching dimensions (${a.dim}D × ${b.dim}D)`);
    }
    // fx-991EX p.29: cross product of two 2D vectors treats z = 0 and returns a 3D vector
    const a3 = a.dim === 2 ? [a.data[0], a.data[1], 0] : a.data;
    const b3 = b.dim === 2 ? [b.data[0], b.data[1], 0] : b.data;
    const res = math.cross(a3, b3) as number[];
    return { kind: 'vector', dim: 3, data: res.map(cleanZero) };
  };

  const parseExpr = (): VecItem => parseAddSub();

  const parseAddSub = (): VecItem => {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      lastWasAngle = false;
      const right = parseMulDiv();
      if (left.kind === 'scalar' && right.kind === 'scalar') {
        left = { kind: 'scalar', value: cleanZero(op === '+' ? left.value + right.value : left.value - right.value) };
      } else if (left.kind === 'vector' && right.kind === 'vector') {
        if (left.dim !== right.dim) {
          throw new Error(
            `Dimension ERROR: cannot ${op === '+' ? 'add' : 'subtract'} ${left.dim}D and ${right.dim}D vectors`
          );
        }
        const res = (op === '+' ? math.add(left.data, right.data) : math.subtract(left.data, right.data)) as number[];
        left = { kind: 'vector', dim: left.dim, data: res.map(cleanZero) };
      } else {
        throw new Error('Dimension ERROR: cannot add/subtract scalar and vector');
      }
    }
    return left;
  };

  const parseMulDiv = (): VecItem => {
    let left = parseDot();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = next().value;
      lastWasAngle = false;
      const right = parseDot();
      if (op === '*') {
        if (left.kind === 'scalar' && right.kind === 'scalar') {
          left = { kind: 'scalar', value: cleanZero(left.value * right.value) };
        } else if (left.kind === 'scalar' && right.kind === 'vector') {
          left = {
            kind: 'vector',
            dim: right.dim,
            data: right.data.map((v) => cleanZero(left.kind === 'scalar' ? left.value * v : v)),
          };
        } else if (left.kind === 'vector' && right.kind === 'scalar') {
          left = {
            kind: 'vector',
            dim: left.dim,
            data: left.data.map((v) => cleanZero(v * (right.kind === 'scalar' ? right.value : 1))),
          };
        } else if (left.kind === 'vector' && right.kind === 'vector') {
          left = computeCross(left, right);
        }
      } else {
        if (right.kind === 'vector') {
          throw new Error('Dimension ERROR: cannot divide by a vector');
        }
        if (right.value === 0) {
          throw new Error('Math ERROR: division by zero');
        }
        if (left.kind === 'scalar') {
          left = { kind: 'scalar', value: cleanZero(left.value / right.value) };
        } else {
          left = {
            kind: 'vector',
            dim: left.dim,
            data: left.data.map((v) => cleanZero(v / right.value)),
          };
        }
      }
    }
    return left;
  };

  // fx-991EX p.9 Priority 9: Dot product (·) binds tighter than ×, ÷ (Priority 10)
  const parseDot = (): VecItem => {
    let left = parseUnary();
    while (peek().type === 'op' && peek().value === '·') {
      next();
      lastWasAngle = false;
      const right = parseUnary();
      if (left.kind !== 'vector' || right.kind !== 'vector') {
        throw new Error('Argument ERROR: dot product requires two vectors');
      }
      left = { kind: 'scalar', value: computeDot(left, right) };
    }
    return left;
  };

  const parseUnary = (): VecItem => {
    if (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      lastWasAngle = false;
      const operand = parseUnary();
      if (op === '+') return operand;
      if (operand.kind === 'scalar') return { kind: 'scalar', value: cleanZero(-operand.value) };
      return { kind: 'vector', dim: operand.dim, data: operand.data.map((v) => cleanZero(-v)) };
    }
    return parsePostfix();
  };

  const parsePostfix = (): VecItem => {
    let val = parsePrimary();
    while (true) {
      const t = peek();
      if (t.type === 'postfix') {
        next();
        lastWasAngle = false;
        if (val.kind === 'vector') {
          throw new Error('Argument ERROR: cannot raise a vector to a power directly');
        }
        if (t.value === '⁻¹') {
          if (val.value === 0) throw new Error('Math ERROR: division by zero');
          val = { kind: 'scalar', value: cleanZero(1 / val.value) };
        } else if (t.value === '²') {
          val = { kind: 'scalar', value: cleanZero(val.value * val.value) };
        } else if (t.value === '³') {
          val = { kind: 'scalar', value: cleanZero(val.value * val.value * val.value) };
        }
      } else if (t.type === 'op' && t.value === '^') {
        next();
        lastWasAngle = false;
        const exp = parseUnary();
        if (val.kind === 'vector' || exp.kind === 'vector') {
          throw new Error('Argument ERROR: vector exponentiation is not supported');
        }
        const p = Math.pow(val.value, exp.value);
        if (!Number.isFinite(p)) throw new Error('Math ERROR');
        val = { kind: 'scalar', value: cleanZero(p) };
      } else {
        break;
      }
    }
    return val;
  };

  const parsePrimary = (): VecItem => {
    const t = peek();
    if (t.type === 'num') {
      next();
      lastWasAngle = false;
      const n = Number(t.value);
      if (!Number.isFinite(n)) throw new Error('Math ERROR');
      return { kind: 'scalar', value: n };
    }

    if (t.type === 'lparen') {
      next();
      const inner = parseExpr();
      if (peek().type === 'rparen') next();
      else if (peek().type !== 'eof') throw new Error('Syntax ERROR: missing ")"');
      return inner;
    }

    if (t.type === 'ident') {
      const name = next().value;
      const lower = name.toLowerCase();

      if (VCT_CONSTS.has(lower)) {
        lastWasAngle = false;
        return { kind: 'scalar', value: lower === 'pi' ? Math.PI : Math.E };
      }

      if (VCT_VARS.has(lower)) {
        lastWasAngle = false;
        return loadVectorVar(lower);
      }

      if (VCT_FUNCS.has(lower)) {
        if (peek().type !== 'lparen') throw new Error(`Syntax ERROR: expected "(" after ${name}`);
        next();
        const args: VecItem[] = [];
        if (peek().type !== 'rparen' && peek().type !== 'eof') {
          args.push(parseExpr());
          while (peek().type === 'comma') {
            next();
            args.push(parseExpr());
          }
        }
        if (peek().type === 'rparen') next();
        else if (peek().type !== 'eof') throw new Error(`Syntax ERROR: missing ")" for ${name}`);

        if (lower === 'abs') {
          if (args.length !== 1) throw new Error('Argument ERROR: Abs requires 1 argument');
          const arg = args[0];
          lastWasAngle = false;
          if (arg.kind === 'scalar') return { kind: 'scalar', value: cleanZero(Math.abs(arg.value)) };
          return { kind: 'scalar', value: cleanZero(Number(math.norm(arg.data))) };
        }

        if (lower === 'unitv') {
          if (args.length !== 1) throw new Error('Argument ERROR: UnitV requires 1 argument');
          const arg = args[0];
          lastWasAngle = false;
          if (arg.kind !== 'vector') throw new Error('Argument ERROR: UnitV requires a vector');
          const mag = Number(math.norm(arg.data));
          if (mag === 0) throw new Error('Math ERROR: zero vector has no unit vector');
          return {
            kind: 'vector',
            dim: arg.dim,
            data: arg.data.map((v) => cleanZero(v / mag)),
          };
        }

        if (lower === 'angle') {
          if (args.length !== 2) throw new Error('Argument ERROR: Angle requires 2 vectors');
          const [a, b] = args;
          if (a.kind !== 'vector' || b.kind !== 'vector') {
            throw new Error('Argument ERROR: Angle requires two vectors');
          }
          if (a.dim !== b.dim) {
            throw new Error(`Dimension ERROR: Angle requires matching dimensions (${a.dim}D, ${b.dim}D)`);
          }
          const magA = Number(math.norm(a.data));
          const magB = Number(math.norm(b.data));
          if (magA === 0 || magB === 0) throw new Error('Math ERROR: zero vector angle undefined');
          // The half-angle identity also resolves almost parallel vectors.
          const u = a.data.map(x => x / magA);
          const v = b.data.map(x => x / magB);
          const rad = 2 * Math.atan2(
            Math.hypot(...u.map((x, i) => x - v[i])),
            Math.hypot(...u.map((x, i) => x + v[i])),
          );
          lastWasAngle = true;
          return {
            kind: 'scalar',
            value: cleanZero(angleUnit === 'DEG' ? (rad * 180) / Math.PI : rad),
          };
        }

        if (lower === 'dot') {
          if (args.length !== 2) throw new Error('Argument ERROR: Dot requires 2 vectors');
          const [a, b] = args;
          if (a.kind !== 'vector' || b.kind !== 'vector') {
            throw new Error('Argument ERROR: Dot requires two vectors');
          }
          lastWasAngle = false;
          return { kind: 'scalar', value: computeDot(a, b) };
        }

        if (lower === 'cross') {
          if (args.length !== 2) throw new Error('Argument ERROR: Cross requires 2 vectors');
          const [a, b] = args;
          if (a.kind !== 'vector' || b.kind !== 'vector') {
            throw new Error('Argument ERROR: Cross requires two vectors');
          }
          lastWasAngle = false;
          return computeCross(a, b);
        }
      }

      throw new Error(`Syntax ERROR: unknown symbol "${name}"`);
    }

    throw new Error('Syntax ERROR');
  };

  const result = parseExpr();
  if (peek().type !== 'eof') {
    throw new Error(`Syntax ERROR: unexpected "${peek().value}"`);
  }

  if (result.kind === 'scalar') {
    return {
      kind: 'scalar',
      raw: result.value,
      formatted: lastWasAngle
        ? `${formatNum(result.value, 9)}${angleUnit === 'DEG' ? '°' : ' rad'}`
        : formatNum(result.value, 10),
      isAngle: lastWasAngle,
    };
  }

  const formatted = result.data.map((v) => formatNum(v, 7));
  const stored: StoredVector = {
    dim: result.dim,
    cells: result.data.map(String),
  };
  let polar2D: { r: string; theta: string } | undefined;
  if (result.dim === 2) {
    const r = Math.hypot(result.data[0], result.data[1]);
    let theta = Math.atan2(result.data[1], result.data[0]);
    if (angleUnit === 'DEG') theta = (theta * 180) / Math.PI;
    polar2D = {
      r: formatNum(r, 7),
      theta: `${formatNum(cleanZero(theta), 7)}${angleUnit === 'DEG' ? '°' : ' rad'}`,
    };
  }

  return {
    kind: 'vector',
    dim: result.dim,
    raw: result.data,
    formatted,
    stored,
    polar2D,
  };
}
