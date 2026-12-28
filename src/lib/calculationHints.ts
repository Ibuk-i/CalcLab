import { evaluateExpression, math, normalizeOperators } from '../engine/mathEngine.ts';
import type { AngleUnit } from '../engine/types';

export function angleHint(expression: string, unit: AngleUnit): AngleUnit | null {
  let degrees = false,
    radians = false;
  for (const match of expression.matchAll(/\b(?:sin|cos|tan)\s*\(/gi)) {
    const start = match.index + match[0].length;
    let depth = 1,
      end = start;
    while (end < expression.length && depth) {
      if (expression[end] === '(') depth++;
      if (expression[end] === ')') depth--;
      if (depth) end++;
    }
    const arg = expression.slice(start, end).trim();
    if (/(?:π|(?:^|[^a-z_])pi(?![a-z_]))/i.test(arg)) radians = true;
    if (/^[+−-]?\s*\d+°?$/.test(arg)) {
      const n = Number(arg.replace(/\D/g, ''));
      if (n > 6 && n <= 360 && (n % 5 === 0 || arg.endsWith('°'))) degrees = true;
    }
  }
  if (degrees === radians) return null;
  const target = degrees ? 'DEG' : 'RAD';
  return target === unit ? null : target;
}

const scalarFunctions = new Set([
  'abs',
  'Abs',
  'sqrt',
  'cbrt',
  'nthRoot',
  'pow',
  'exp',
  'log',
  'log10',
  'ln',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'factorial',
  'nCr',
  'nPr',
  'round',
  'floor',
  'ceil',
  'min',
  'max',
  'hypot',
  'gcd',
  'lcm',
  'arg',
  'Arg',
  'conj',
  're',
  'im',
  'phasor',
  'Pol',
  'Rec',
]);

// Model output is untrusted. Never pass assignments, ranges, accessors, blocks,
// or arbitrary function calls into the automatic live preview.
export function safeScalarExpression(
  text: string,
  extraFunctions: string[] = [],
  constantOnly = false,
  allowedSymbols?: ReadonlySet<string>,
) {
  if (!text.trim() || text.length > 512 || /[\n\r;#]/.test(text)) return false;
  try {
    const tree = math.parse(normalizeOperators(text));
    tree.traverse((node, path, parent) => {
      if (math.isConstantNode(node) && Number.isFinite(node.value)) return;
      if (math.isParenthesisNode(node)) return;
      if (math.isOperatorNode(node) && ['+', '-', '*', '/', '^', '!', '%'].includes(node.op)) return;
      if (
        math.isFunctionNode(node) &&
        math.isSymbolNode(node.fn) &&
        (scalarFunctions.has(node.fn.name) || extraFunctions.includes(node.fn.name))
      )
        return;
      if (
        math.isSymbolNode(node) &&
        ((path === 'fn' && math.isFunctionNode(parent)) ||
          ['pi', 'e'].includes(node.name) ||
          (!constantOnly && (!allowedSymbols || allowedSymbols.has(node.name))))
      )
        return;
      throw new Error('Unsupported expression');
    });
    return true;
  } catch {
    return false;
  }
}

export function matchesDecimal(candidate: string, decimal: string, angle?: string) {
  const expected = Number(decimal);
  if (!decimal.trim() || !Number.isFinite(expected) || !safeScalarExpression(candidate, [], true))
    return false;
  const res = evaluateExpression(candidate, angle === 'RAD' ? 'RAD' : 'DEG', 'CALCULATE');
  if (res.isError || typeof res.rawValue !== 'number' || res.coordinates) return false;
  return Math.abs(res.rawValue - expected) <= Math.min(1e-6, Math.abs(expected) * 1e-4);
}

// Preserve exact input when the model cannot supply a verified simplification.
export function verifiedSymbolicInput(expression: string, decimal: string) {
  const candidate = normalizeOperators(expression);
  if (!/\b(pi|e|sqrt)\b/.test(candidate) ||
      /[^0-9+*/^() -]/.test(candidate.replace(/\b(pi|e|sqrt)\b/g, '')) ||
      !matchesDecimal(candidate, decimal)) return null;
  return { exactLatex: math.parse(candidate).toTex(), evaluatableExpression: candidate };
}

export function describeOperands(
  expression: string,
  bank: Record<string, { cells: unknown }>,
  answerName: string,
  answer: { cells: unknown } | null,
) {
  const operands = Object.entries({ ...bank, [answerName]: answer })
    .filter(([name, entry]) => entry && new RegExp('\\b' + name + '\\b', 'i').test(expression))
    .map(([name, entry]) => name + ' = ' + JSON.stringify(entry?.cells));
  return [expression, ...operands].join('\n');
}
