import type { BaseType } from './types';

export interface BaseNOptnAction {
  type: 'INSERT';
  token: string;
}

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

function checkedInt(value: number): number {
  if (value < INT32_MIN || value > INT32_MAX) throw new Error('Math ERROR: 32-bit overflow');
  return value | 0;
}

const BASE_RADIX: Record<BaseType, number> = {
  DEC: 10,
  HEX: 16,
  BIN: 2,
  OCT: 8,
};

const BASE_DIGIT_RE: Record<BaseType, RegExp> = {
  DEC: /^[0-9]+$/,
  HEX: /^[0-9A-F]+$/,
  BIN: /^[01]+$/,
  OCT: /^[0-7]+$/,
};

const PREFIX_TO_BASE: Record<string, BaseType> = {
  d: 'DEC',
  h: 'HEX',
  b: 'BIN',
  o: 'OCT',
};

/**
 * Format a 32-bit signed integer matching Casio fx-570/991EX User's Guide pp. 23–24.
 * Negative BIN/OCT/HEX values use exact 32-bit two's complement.
 */
export function formatBaseNGrouped(val: number, base: BaseType): string {
  const int32 = val | 0;
  if (base === 'DEC') return int32.toString(10);
  const u32 = int32 >>> 0;
  if (base === 'HEX') {
    return u32.toString(16).toUpperCase().padStart(8, '0');
  }
  if (base === 'OCT') {
    return u32.toString(8).padStart(11, '0');
  }
  // BIN: 32-bit grouped in nibbles (4-bit blocks)
  const bin = u32.toString(2).padStart(32, '0');
  return bin.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Compact formatting (no extra leading zeros) suitable for inserting into expressions.
 */
export function formatBaseNCompact(val: number, base: BaseType): string {
  const int32 = val | 0;
  if (base === 'DEC') return int32.toString(10);
  const u32 = int32 >>> 0;
  if (base === 'HEX') return u32.toString(16).toUpperCase();
  if (base === 'OCT') return u32.toString(8);
  return u32.toString(2);
}

/**
 * Validate and parse a single unsigned integer literal in the given base into 32-bit signed int.
 */
function parseUnsignedLiteral(digits: string, base: BaseType): number {
  const upper = digits.toUpperCase();
  if (!BASE_DIGIT_RE[base].test(upper)) {
    throw new Error(`Syntax ERROR: "${digits}" is invalid in ${base}`);
  }
  const big = BigInt(base === 'DEC' ? upper : `0${base === 'HEX' ? 'x' : base === 'BIN' ? 'b' : 'o'}${upper}`);
  if (base === 'DEC') {
    if (big > BigInt(INT32_MAX) + 1n) {
      throw new Error('Math ERROR: value exceeds 32-bit signed range');
    }
    if (big === BigInt(INT32_MAX) + 1n) {
      // Allow 2147483648 temporarily so unary minus produces -2147483648
      return 2147483648;
    }
    return Number(big) | 0;
  }
  // HEX, BIN, OCT accept full 32-bit unsigned two's complement range (0..0xFFFFFFFF)
  if (big > 0xFFFFFFFFn) {
    throw new Error('Math ERROR: value exceeds 32-bit range');
  }
  return Number(big) | 0;
}

type BaseTokType = 'num' | 'op' | 'logic' | 'func' | 'lparen' | 'rparen' | 'eof';

interface BaseTok {
  type: BaseTokType;
  value: string;
  base?: BaseType;
}

const LOGIC_KEYWORDS = new Set(['and', 'or', 'xor', 'xnor']);
const FUNC_KEYWORDS = new Set(['not', 'neg']);

function tokenizeBaseN(raw: string, activeBase: BaseType): BaseTok[] {
  const s = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');

  const tokens: BaseTok[] = [];
  let idx = 0;

  while (idx < s.length) {
    const ch = s[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }

    if (ch === '.') {
      throw new Error('Syntax ERROR: decimals not supported in Base-N');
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
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      idx++;
      continue;
    }

    if (/[0-9A-Za-z]/.test(ch)) {
      const start = idx;
      while (idx < s.length && /[0-9A-Za-z]/.test(s[idx])) idx++;
      const word = s.slice(start, idx);
      const lower = word.toLowerCase();

      // Bitwise logic keyword
      if (LOGIC_KEYWORDS.has(lower)) {
        tokens.push({ type: 'logic', value: lower });
        continue;
      }

      // Unary bitwise/negation function keyword
      if (FUNC_KEYWORDS.has(lower)) {
        tokens.push({ type: 'func', value: lower });
        continue;
      }

      // Mixed-base prefix attached to digits: d10, hFF, b1010, o77 (allow optional space: d 10)
      if (word.length === 1 && (word in PREFIX_TO_BASE || word === 'H' || word === 'O')) {
        const prefBase = PREFIX_TO_BASE[lower];
        let look = idx;
        while (look < s.length && /\s/.test(s[look])) look++;
        let digEnd = look;
        while (digEnd < s.length && /[0-9A-Fa-f]/.test(s[digEnd])) digEnd++;

        const nextRaw = s.slice(look, digEnd);
        if (nextRaw.length > 0) {
          tokens.push({ type: 'num', value: nextRaw, base: prefBase });
          idx = digEnd;
          continue;
        }
        throw new Error(`Syntax ERROR: expected digits after "${word}"`);
      }

      // Check attached mixed-base prefix: d10, h1A, b1010, o77
      // IMPORTANT: in HEX mode, `b10` or `d10` is ambiguous with hex literals `B10` / `D10`!
      // Match lowercase prefix `d`, `h`, `b`, `o` explicitly (fx-991EX uses lowercase d/h/b/o prefixes).
      const firstChar = word[0];
      if (firstChar in PREFIX_TO_BASE && word.length > 1) {
        const rest = word.slice(1);
        const prefBase = PREFIX_TO_BASE[firstChar];
        if (BASE_DIGIT_RE[prefBase].test(rest.toUpperCase())) {
          tokens.push({ type: 'num', value: rest, base: prefBase });
          continue;
        }
        throw new Error(`Syntax ERROR: "${rest}" is invalid in ${prefBase}`);
      }
      // Also allow uppercase H/O prefix (never hex digits)
      if ((firstChar === 'H' || firstChar === 'O') && word.length > 1) {
        const rest = word.slice(1);
        const prefBase = PREFIX_TO_BASE[firstChar.toLowerCase()];
        if (BASE_DIGIT_RE[prefBase].test(rest.toUpperCase())) {
          tokens.push({ type: 'num', value: rest, base: prefBase });
          continue;
        }
        throw new Error(`Syntax ERROR: "${rest}" is invalid in ${prefBase}`);
      }

      // Plain literal in the active base
      if (BASE_DIGIT_RE[activeBase].test(word.toUpperCase())) {
        tokens.push({ type: 'num', value: word, base: activeBase });
        continue;
      }

      throw new Error(`Syntax ERROR: "${word}" is invalid in ${activeBase}`);
    }

    throw new Error(`Syntax ERROR: unexpected "${ch}"`);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

/**
 * Evaluate a Base-N expression using Casio fx-570/991EX rules (pp. 8–9, 23–24).
 * Returns a 32-bit signed integer.
 */
export function evaluateBaseNExpression(rawExpr: string, activeBase: BaseType): number {
  const trimmed = rawExpr.trim();
  if (!trimmed) return 0;

  const tokens = tokenizeBaseN(trimmed, activeBase);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  // Precedence (low -> high):
  // 1. or, xor, xnor (Priority 13)
  // 2. and (Priority 12)
  // 3. +, - (Priority 11)
  // 4. *, / (Priority 10, integer division truncated toward 0)
  // 5. Unary +, -, Not, Neg
  // 6. Primary (number, parens)

  const parseOrXorXnor = (): number => {
    let left = parseAnd();
    while (
      peek().type === 'logic' &&
      (peek().value === 'or' || peek().value === 'xor' || peek().value === 'xnor')
    ) {
      const op = next().value;
      const right = parseAnd();
      if (op === 'or') left = (left | right) | 0;
      else if (op === 'xor') left = (left ^ right) | 0;
      else left = (~(left ^ right)) | 0;
    }
    return left | 0;
  };

  const parseAnd = (): number => {
    let left = parseAddSub();
    while (peek().type === 'logic' && peek().value === 'and') {
      next();
      const right = parseAddSub();
      left = (left & right) | 0;
    }
    return left | 0;
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      const right = parseMulDiv();
      if (op === '+') left = checkedInt(left + right);
      else left = checkedInt(left - right);
    }
    return left | 0;
  };

  const parseMulDiv = (): number => {
    let left = parseUnary();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = next().value;
      const right = parseUnary();
      if (op === '*') {
        left = checkedInt(left * right);
      } else {
        if (right === 0) throw new Error('Math ERROR: division by zero');
        // fx-991EX p.23: fractional part is cut off (truncated toward zero)
        left = checkedInt(Math.trunc(left / right));
      }
    }
    return left | 0;
  };

  const parseUnary = (): number => {
    const t = peek();
    if (t.type === 'op' && t.value === '+') {
      next();
      return parseUnary() | 0;
    }
    if (t.type === 'op' && t.value === '-') {
      next();
      const nxt = peek();
      if (nxt.type === 'num' && nxt.base === 'DEC' && nxt.value === '2147483648') {
        next();
        return INT32_MIN;
      }
      const val = parseUnary();
      return checkedInt(-val);
    }
    if (t.type === 'func' && (t.value === 'not' || t.value === 'neg')) {
      next();
      const val = parseUnary();
      return t.value === 'not' ? (~val | 0) : ((~val + 1) | 0);
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const t = peek();
    if (t.type === 'num') {
      next();
      const parsed = parseUnsignedLiteral(t.value, t.base ?? activeBase);
      if (parsed === 2147483648) {
        throw new Error('Math ERROR: value exceeds 32-bit signed range');
      }
      return parsed | 0;
    }
    if (t.type === 'lparen') {
      next();
      const inner = parseOrXorXnor();
      if (peek().type === 'rparen') next();
      else if (peek().type !== 'eof') throw new Error('Syntax ERROR: missing ")"');
      return inner | 0;
    }
    throw new Error('Syntax ERROR');
  };

  const result = parseOrXorXnor();
  if (peek().type !== 'eof') {
    throw new Error(`Syntax ERROR: unexpected "${peek().value}"`);
  }
  return result | 0;
}

export { BASE_RADIX };
