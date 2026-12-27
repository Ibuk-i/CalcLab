import { evaluateExpression, math } from './mathEngine';
import type { AngleUnit, CustomFormula, HistoryEntry, VariableScope } from './types';
import type { FormulaVariable, SmartFormulaResult } from '../lib/aiHelper';

const functions = new Set([
  'sqrt',
  'cbrt',
  'abs',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'log10',
  'ln',
  'exp',
  'pow',
  'min',
  'max',
  'hypot',
  'round',
  'floor',
  'ceil',
  'sign',
  'nthRoot',
]);
const operators = new Set(['+', '-', '*', '/', '^']);
const constants = new Set(['pi', 'e']);
const invalid = 'This formula cannot be evaluated safely. Try a more specific search.';

// Validate the tree before passing model output to the same compiler as saved formulas.
// Only scalar arithmetic, named inputs and known functions may enter the library.
export function prepareFormula(result: SmartFormulaResult) {
  if (result.expression.length > 1024 || result.latex.length > 4096 || result.variables.length > 32)
    throw new Error(invalid);
  const names = new Map<string, string>();
  for (const { symbol } of result.variables) {
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(symbol) ||
      names.has(symbol) ||
      functions.has(symbol) ||
      constants.has(symbol) ||
      symbol in Object.prototype ||
      ['prototype', 'end', 'to', 'and', 'or', 'not', 'xor', 'mod'].includes(symbol)
    )
      throw new Error(invalid);
    // Prevent CalcLab's unit and imaginary-number shorthand from rewriting a parameter.
    let param = /^(?:A|F|MA|MF|[jJ]\d*)$/.test(symbol) ? 'v_' + symbol : symbol;
    while ([...names.values()].includes(param)) param = 'v_' + param;
    names.set(symbol, param);
  }
  const used = new Set<string>();
  try {
    const tree = math.parse(
      result.expression.replaceAll('π', 'pi').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-'),
    );
    tree.traverse((node, path, parent) => {
      if (math.isParenthesisNode(node)) return;
      if (math.isConstantNode(node) && Number.isFinite(node.value)) return;
      if (math.isOperatorNode(node) && operators.has(node.op)) return;
      if (math.isFunctionNode(node) && math.isSymbolNode(node.fn) && functions.has(node.fn.name)) return;
      if (math.isSymbolNode(node)) {
        if (path === 'fn' && math.isFunctionNode(parent) && functions.has(node.name)) return;
        if (constants.has(node.name)) return;
        if (names.has(node.name)) {
          used.add(node.name);
          return;
        }
      }
      throw new Error(invalid);
    });
    if (used.size !== names.size) throw new Error(invalid);
    const body = tree
      .transform((node) =>
        math.isSymbolNode(node) && names.has(node.name) ? new math.SymbolNode(names.get(node.name)!) : node,
      )
      .toString({ implicit: 'show' });
    return { body, params: [...names.values()] };
  } catch {
    throw new Error(invalid);
  }
}

export function formulaName(title: string, formulas: CustomFormula[]) {
  const words = title.match(/[a-zA-Z0-9]+/g) ?? [];
  const base =
    'smart' +
    (words
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join('')
      .slice(0, 42) || 'Formula');
  const taken = new Set(formulas.map((f) => f.name.toLowerCase()));
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = base + i;
  return name;
}

function numericValue(value: unknown, unit?: string): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (unit && math.isUnit(value)) {
    try {
      const converted = value.toNumber(unit.trim().replaceAll('Ω', 'ohm'));
      if (Number.isFinite(converted)) return converted;
    } catch {
      // Incompatible dimensions must not silently lose their units.
    }
  }
}

export function solveFormula(
  formula: Pick<CustomFormula, 'body' | 'params'> & { variables?: FormulaVariable[] },
  values: string[],
  angle: AngleUnit,
  scope: VariableScope,
  formulas: CustomFormula[],
) {
  const args: number[] = [];
  for (const [index, raw] of values.entries()) {
    if (!raw.trim()) continue;
    const value = evaluateExpression(raw, angle, 'CALCULATE', { ...scope }, formulas);
    const n = numericValue(value.rawValue, formula.variables?.[index]?.defaultUnit);
    if (value.isError || n === undefined) return { invalidIndex: index };
    args.push(n);
  }
  if (args.length !== formula.params.length) return {};
  // Use the saved-function path for identical angle, precedence and parameter handling.
  const local = { ...formula, name: 'smartPreview', id: 'preview' };
  const result = evaluateExpression('smartPreview(' + args.join(',') + ')', angle, 'CALCULATE', {}, [local]);
  if (result.isError || typeof result.rawValue !== 'number' || !Number.isFinite(result.rawValue))
    return { error: 'No finite real result. Check the values and units.' };
  return { text: result.primaryText, value: String(result.rawValue) };
}

export function historyChoices(variable: FormulaVariable, scope: VariableScope, history: HistoryEntry[]) {
  const entries: { label: string; value: string; rank: number }[] = [];
  const match = (name: string) =>
    name === variable.symbol ? 0 : name.toLowerCase() === variable.symbol.toLowerCase() ? 1 : 2;
  for (const name of ['A', 'B', 'C', 'D', 'E', 'F', 'x', 'y', 'M']) {
    const n = numericValue(scope[name], variable.defaultUnit);
    if (n !== undefined)
      entries.push({ label: name + ' = ' + n, value: String(n), rank: match(name) === 2 ? 4 : match(name) });
  }
  for (const item of history) {
    const label = item.label?.trim() || item.expression.trim();
    const raw = item.resultSummary.trim();
    const unit = variable.defaultUnit?.trim();
    let value = raw;
    if (unit && /^[+-]?[\d.eE+-]+\s+[a-zA-ZΩ]/.test(raw)) {
      try {
        const converted = numericValue(math.unit(raw.replaceAll('Ω', 'ohm')), unit);
        if (converted === undefined) continue;
        value = String(converted);
      } catch {
        continue;
      }
    }
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) continue;
    entries.push({ label: label.slice(0, 32) + ' → ' + raw, value, rank: match(label) });
  }
  const sorted = entries.sort((a, b) => a.rank - b.rank);
  return [...sorted.filter((e) => e.rank < 4).slice(0, 8), ...sorted.filter((e) => e.rank === 4)];
}
