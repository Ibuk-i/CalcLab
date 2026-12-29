import katex from 'katex';
import { fractions, OPEN } from './fractionEditor.ts';

const CURSOR_LATEX = '\\textcolor{#34d399}{\\htmlClass{lcd-cursor}{\\mathbf{|}}}';

type TokenKind = 'open' | 'close' | 'func' | 'power' | 'slash' | 'factor';

interface LatexToken {
  latex: string;
  start: number;
  len: number;
  kind: TokenKind;
}

interface FractionNode {
  kind: 'frac';
  start: number;
  len: number;
  numerator: LatexNode[];
  denominator: LatexNode[];
}

type LatexNode = LatexToken | FractionNode;

/** Convert a source range (with its absolute offset) to annotated LaTeX. */
function convertRange(s: string, base: number): string {
  return renderNodes(applyFractions(tokenize(s, base)));
}

/** Find matching closing paren index starting after '('. Returns -1 if unclosed. */
function findMatchingParen(s: string, openIdx: number): number {
  let depth = 1;
  for (let i = openIdx + 1; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const FUNC_PREFIXES: { text: string; latex: string }[] = [
  { text: 'sin⁻¹(', latex: '\\sin^{-1}(' },
  { text: 'cos⁻¹(', latex: '\\cos^{-1}(' },
  { text: 'tan⁻¹(', latex: '\\tan^{-1}(' },
  { text: 'd/dx(', latex: '\\frac{d}{dx}(' },
  { text: '∫(', latex: '\\int(' },
  { text: 'Σ(', latex: '\\sum(' },
  { text: 'sin(', latex: '\\sin(' },
  { text: 'cos(', latex: '\\cos(' },
  { text: 'tan(', latex: '\\tan(' },
  { text: 'asin(', latex: '\\asin(' },
  { text: 'acos(', latex: '\\acos(' },
  { text: 'atan(', latex: '\\atan(' },
  { text: 'Pol(', latex: '\\operatorname{Pol}(' },
  { text: 'Rec(', latex: '\\operatorname{Rec}(' },
  { text: 'log(', latex: '\\log(' },
  { text: 'ln(', latex: '\\ln(' },
  { text: 'abs(', latex: '\\text{Abs}(' },
  { text: 'Abs(', latex: '\\text{Abs}(' },
  { text: 'arg(', latex: '\\arg(' },
  { text: 'Arg(', latex: '\\arg(' },
  { text: 'Conjg(', latex: '\\text{Conjg}(' },
  { text: 'conj(', latex: '\\text{conj}(' },
  { text: 'ReP(', latex: '\\text{ReP}(' },
  { text: 're(', latex: '\\text{Re}(' },
  { text: 'ImP(', latex: '\\text{ImP}(' },
  { text: 'im(', latex: '\\text{Im}(' },
];

const RADICAL_PREFIXES: { text: string; open: string; close: string }[] = [
  { text: '√(', open: '\\sqrt{', close: '}' },
  { text: '∛(', open: '\\sqrt[3]{', close: '}' },
  { text: 'sqrt(', open: '\\sqrt{', close: '}' },
  { text: 'cbrt(', open: '\\sqrt[3]{', close: '}' },
];

function escapeLatexChar(ch: string): string {
  if ('%#&_${}~^\\'.includes(ch)) return `\\${ch}`;
  return ch;
}

/**
 * Tokenize a source range into position-tagged LaTeX pieces.
 * Bracketed groups (radicals, powers) are converted recursively so every visible
 * character keeps its original source index for tap-to-cursor hit testing.
 */
function tokenize(s: string, base: number): LatexToken[] {
  const tokens: LatexToken[] = [];
  const push = (latex: string, start: number, len: number, kind: TokenKind = 'factor') => {
    tokens.push({ latex, start: base + start, len, kind });
  };

  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const at = (len: number, latex: string, kind: TokenKind = 'factor') => {
      push(latex, i, len, kind);
      i += len;
    };

    // Preserve the evaluator's argument order and source offsets, even though
    // the limits appear to the left of the body on the LCD.
    const calculus = rest.match(/^(∫|Σ|d\/dx)\(/);
    if (calculus) {
      const op = calculus[1];
      const end = findMatchingParen(rest, op.length);
      const fields: string[] = [];
      let start = calculus[0].length, depth = 0;
      for (let j = start; j <= end; j++) {
        if (j === end || (rest[j] === ',' && depth === 0)) {
          while (start < j && rest[start] === ' ') start++;
          fields.push(start === j
            ? '\\htmlData{pos=' + (base + i + start) + ',len=0}{\\square}'
            : convertRange(rest.slice(start, j), base + i + start));
          start = j + 1;
        } else if (rest[j] === '(') depth++;
        else if (rest[j] === ')') depth--;
      }
      if (fields.length === (op === 'd/dx' ? 2 : 3)) {
        const [body, low, high] = fields;
        const latex = op === 'd/dx'
          ? '\\left.\\frac{d}{dx}\\left(' + body + '\\right)\\right|_{x=' + low + '}'
          : op === 'Σ'
            ? '\\sum\\limits_{x=' + low + '}^{' + high + '}\\left(' + body + '\\right)'
            : '\\int_{' + low + '}^{' + high + '} ' + body + '\\,\\mathrm{d}x';
        at(end + 1, '{\\displaystyle ' + latex + '}');
        continue;
      }
    }
    if (s[i] === OPEN) {
      const group = fractions(rest).find(f => f.start === 0);
      if (group) {
        const slot = (a: number, b: number) => a === b
          ? `\\htmlData{pos=${base + i + a},len=0}{\\square}`
          : convertRange(rest.slice(a, b), base + i + a);
        at(group.end + 1, `\\frac{${slot(1, group.bar)}}{${slot(group.bar + 1, group.end)}}`);
        continue;
      }
    }
    // Complex-format and unit directives
    const directive = rest.match(/^▸\s*(r\s*\\angle\s*θ|a\s*\+\s*bi)/);
    if (directive) {
      const text = directive[1].replace(/\s+/g, '');
      at(directive[0].length, text.startsWith('r') ? ' \\triangleright r\\angle\\theta ' : ' \\triangleright a+bi ');
      continue;
    }
    if (rest.startsWith('▸')) {
      at(1, ' \\triangleright ');
      continue;
    }

    // Scientific notation ×10^(n) / ×10^n / ×10^
    if (rest.startsWith('×10^(')) {
      const openParen = i + 4;
      const closeParen = findMatchingParen(s, openParen);
      if (closeParen !== -1) {
        const inner = convertRange(s.slice(openParen + 1, closeParen), base + openParen + 1);
        push(`\\times 10^{${inner}}`, i, closeParen - i + 1);
        i = closeParen + 1;
        continue;
      }
      const inner = convertRange(s.slice(openParen + 1), base + openParen + 1);
      push(`\\times 10^{${inner}}`, i, s.length - i);
      i = s.length;
      continue;
    }
    const sciShort = rest.match(/^×10\^([+−-]?[0-9a-zA-Z.]+)/);
    if (sciShort) {
      at(sciShort[0].length, `\\times 10^{${sciShort[1]}}`);
      continue;
    }
    if (rest.startsWith('×10^')) {
      at(4, '\\times 10^{}');
      continue;
    }

    // Radicals: wrap the whole balanced group and convert its contents recursively
    const radical = RADICAL_PREFIXES.find((r) => rest.startsWith(r.text));
    if (radical) {
      const openParen = i + radical.text.length - 1;
      const closeParen = findMatchingParen(s, openParen);
      if (closeParen !== -1) {
        const inner = convertRange(s.slice(openParen + 1, closeParen), base + openParen + 1);
        push(`${radical.open}${inner}${radical.close}`, i, closeParen - i + 1);
        i = closeParen + 1;
        continue;
      }
      const inner = convertRange(s.slice(openParen + 1), base + openParen + 1);
      push(`${radical.open}${inner}${radical.close}`, i, s.length - i);
      i = s.length;
      continue;
    }

    // Function prefixes (the trailing '(' acts as a bracket for fraction grouping)
    const func = FUNC_PREFIXES.find((f) => rest.startsWith(f.text));
    if (func) {
      at(func.text.length, func.latex, 'func');
      continue;
    }

    // Parenthesized powers ^(...)
    if (rest.startsWith('^(')) {
      const openParen = i + 1;
      const closeParen = findMatchingParen(s, openParen);
      if (closeParen !== -1) {
        const inner = convertRange(s.slice(openParen + 1, closeParen), base + openParen + 1);
        push(`^{${inner}}`, i, closeParen - i + 1, 'power');
        i = closeParen + 1;
        continue;
      }
      const inner = convertRange(s.slice(openParen + 1), base + openParen + 1);
      push(`^{${inner}}`, i, s.length - i, 'power');
      i = s.length;
      continue;
    }
    const simplePower = rest.match(/^\^([+−-]?[a-zA-Z0-9.]+)/);
    if (simplePower) {
      at(simplePower[0].length, `^{${simplePower[1]}}`, 'power');
      continue;
    }
    if (rest.startsWith('⁻¹')) {
      at(2, '^{-1}', 'power');
      continue;
    }
    if (rest.startsWith('²') || rest.startsWith('³') || rest.startsWith('°')) {
      at(1, rest[0] === '²' ? '^{2}' : rest[0] === '³' ? '^{3}' : '^\\circ ', 'power');
      continue;
    }

    // Numbers (including scientific notation such as 1e-3)
    const num = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (num) {
      at(num[0].length, num[0]);
      continue;
    }

    // Identifiers and unit keywords
    const word = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (word) {
      const w = word[0];
      const latex = w === 'to' ? ' \\rightarrow ' : w === 'Ans' ? '\\text{Ans}' : w;
      at(w.length, latex);
      continue;
    }

    // Operators and brackets
    switch (s[i]) {
      case '(':
        at(1, '(', 'open');
        continue;
      case ')':
        at(1, ')', 'close');
        continue;
      case ',':
        at(1, ', ');
        continue;
      case '/':
      case '÷':
        at(1, '/', 'slash');
        continue;
      case '×':
        at(1, ' \\times ');
        continue;
      case '−':
      case '-':
        at(1, ' - ');
        continue;
      case '+':
        at(1, ' + ');
        continue;
      case '∠':
      case '<':
        at(1, ' \\angle ');
        continue;
      case '*':
        at(1, ' \\cdot ');
        continue;
      case 'π':
        at(1, '\\pi ');
        continue;
      case ' ':
      case '\t':
        i++;
        continue;
      default:
        at(1, escapeLatexChar(s[i]));
        continue;
    }
  }
  return tokens;
}

const isPower = (node: LatexNode): boolean =>
  node.kind !== 'frac' && node.kind === 'power';

const isFactorLike = (node: LatexNode): boolean =>
  node.kind === 'frac' || (node.kind !== 'slash' && node.kind !== 'open' && node.kind !== 'close');

/** Convert '/' operators into stacked fractions over adjacent single factors. */
function applyFractions(tokens: LatexToken[]): LatexNode[] {
  const out: LatexNode[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t.kind !== 'slash') {
      out.push(t);
      i++;
      continue;
    }

    // Numerator: one factor immediately before '/', including matching brackets
    // and trailing powers. Parenthesized powers descend into out.
    let numStart = out.length;
    while (numStart > 0 && isPower(out[numStart - 1])) numStart--;
    if (numStart > 0 && out[numStart - 1].kind === 'close') {
      let depth = 1;
      let j = numStart - 2;
      while (j >= 0 && depth > 0) {
        const node = out[j];
        if (node.kind === 'close' || node.kind === 'func') depth++;
        else if (node.kind === 'open') depth--;
        j--;
      }
      numStart = Math.max(0, j + 1);
    } else if (numStart > 0 && isFactorLike(out[numStart - 1])) {
      numStart--;
    } else {
      numStart = out.length;
    }
    const numerator = out.splice(numStart);

    // Denominator: one factor immediately after '/', including balanced brackets
    // and trailing powers (so 1/2×3 displays as (1/2)×3, matching evaluation).
    let j = i + 1;
    const denominator: LatexNode[] = [];
    const first = tokens[j];
    if (first && (first.kind === 'open' || first.kind === 'func')) {
      if (first.kind === 'func' && tokens[j + 1]?.kind === 'open') {
        denominator.push(first);
        j++;
      }
      let depth = 0;
      while (j < tokens.length) {
        const tk = tokens[j];
        denominator.push(tk);
        if (tk.kind === 'open' || tk.kind === 'func') depth++;
        else if (tk.kind === 'close') {
          depth--;
          if (depth === 0) {
            j++;
            break;
          }
        }
        j++;
      }
    } else if (first && isFactorLike(first)) {
      denominator.push(first);
      j++;
    }
    while (j < tokens.length && isPower(tokens[j])) {
      denominator.push(tokens[j]);
      j++;
    }

    const start = numerator.length
      ? numerator[0].start
      : denominator.length
        ? denominator[0].start
        : t.start;
    const last = denominator.length
      ? denominator[denominator.length - 1]
      : numerator.length
        ? numerator[numerator.length - 1]
        : t;
    const end = last.start + last.len;
    out.push({ kind: 'frac', start, len: Math.max(0, end - start), numerator, denominator });
    i = j;
  }
  return out;
}

function renderNodes(nodes: LatexNode[]): string {
  let latex = '';
  for (const node of nodes) {
    if (node.kind === 'frac') {
      const inner = `\\frac{${renderNodes(node.numerator)}}{${renderNodes(node.denominator)}}`;
      latex += `\\htmlData{pos=${node.start},len=${node.len}}{${inner}}`;
    } else if (/^[\d.]+$/.test(node.latex)) {
      // Keep numbers intact through fraction grouping, then expose digit stops.
      for (let i = 0; i < node.len; i++)
        latex += `\\htmlData{pos=${node.start + i},len=1}{${node.latex[i]}}`;
    } else {
      latex += `\\htmlData{pos=${node.start},len=${node.len}}{${node.latex}}`;
    }
  }
  return latex;
}

function findMatchingBrace(s: string, openIdx: number): number {
  let depth = 1;
  for (let i = openIdx + 1; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return s.length - 1;
}

/** Place the blinking cursor at the token boundary nearest cursorPos. */
function insertCursor(latex: string, cursorPos: number): string {
  const re = /\\htmlData\{pos=(\d+),len=(\d+)\}\{/g;
  let bestAfter: { pos: number; end: number; insertAt: number } | null = null;
  let bestBefore: { pos: number; insertAt: number } | null = null;
  let match: RegExpExecArray | null;
  while ((match = re.exec(latex)) !== null) {
    const pos = Number(match[1]);
    const len = Number(match[2]);
    const insertAt = match.index;
    if (pos + len === cursorPos) {
      const closeIdx = findMatchingBrace(latex, match.index + match[0].length - 1);
      bestAfter = { pos, end: pos + len, insertAt: closeIdx + 1 };
    }
    if (pos === cursorPos && (!bestBefore || insertAt < bestBefore.insertAt)) {
      bestBefore = { pos, insertAt };
    }
  }
  if (bestAfter) {
    return latex.slice(0, bestAfter.insertAt) + CURSOR_LATEX + latex.slice(bestAfter.insertAt);
  }
  if (bestBefore) {
    return latex.slice(0, bestBefore.insertAt) + CURSOR_LATEX + latex.slice(bestBefore.insertAt);
  }
  // Cursor falls inside a multi-character token or trailing whitespace: pick nearest edge
  let closest: { boundary: number; insertAt: number; dist: number } | null = null;
  re.lastIndex = 0;
  while ((match = re.exec(latex)) !== null) {
    const pos = Number(match[1]);
    const len = Number(match[2]);
    if (cursorPos < pos || cursorPos > pos + len) continue;
    const dist = Math.min(Math.abs(cursorPos - pos), Math.abs(cursorPos - (pos + len)));
    if (!closest || dist < closest.dist) {
      const after = cursorPos - pos > len / 2;
      closest = {
        boundary: after ? pos + len : pos,
        insertAt: after ? findMatchingBrace(latex, match.index + match[0].length - 1) + 1 : match.index,
        dist,
      };
    }
  }
  if (closest) {
    return latex.slice(0, closest.insertAt) + CURSOR_LATEX + latex.slice(closest.insertAt);
  }
  return latex + CURSOR_LATEX;
}

/**
 * Convert calculator expression string into Natural Textbook LaTeX.
 * Every '/' renders as a stacked fraction bar, and all tokens carry data-pos
 * attributes so tapping the LCD places the cursor at the right character.
 */
export function exprToLatex(expr: string, cursorPos?: number): string {
  if (!expr) return CURSOR_LATEX;
  const latex = renderNodes(applyFractions(tokenize(expr, 0)));
  return cursorPos === undefined ? latex : insertCursor(latex, cursorPos);
}

export function renderKatexHtml(latex: string, displayMode = false, external = false): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      ...(external ? { maxSize: 12, maxExpand: 250 } : {}),
      trust: (ctx) => !external && (ctx.command === '\\htmlClass' || ctx.command === '\\htmlData'),
    });
  } catch {
    return external ? '' : latex;
  }
}
