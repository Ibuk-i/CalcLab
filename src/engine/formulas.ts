import type { CustomFormula } from './types';

export const FORMULAS_STORAGE_KEY = 'fx991ex_pwa_formulas_v1';

export const DEFAULT_FORMULAS: CustomFormula[] = [
  {
    id: 'default-par',
    name: 'par',
    params: ['a', 'b'],
    body: '(a * b) / (a + b)',
    description: 'Parallel resistors / impedances',
  },
  {
    id: 'default-xc',
    name: 'xc',
    params: ['f', 'C'],
    body: '1 / (2 * pi * f * C)',
    description: 'Capacitive reactance (Ω)',
  },
];

export function loadFormulas(): CustomFormula[] {
  try {
    const raw = localStorage.getItem(FORMULAS_STORAGE_KEY);
    if (raw) {
      const entries = JSON.parse(raw);
      if (Array.isArray(entries)) {
        const parsed: CustomFormula[] = entries.filter(f => f && typeof f.id === 'string' &&
          typeof f.name === 'string' && typeof f.body === 'string' &&
          Array.isArray(f.params) && f.params.every((x: unknown) => typeof x === 'string') &&
          (f.description === undefined || typeof f.description === 'string'));
        // Seed only on first use. Deleted defaults must stay deleted on reload.
        return entries.length && !parsed.length ? DEFAULT_FORMULAS : parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_FORMULAS;
}

export function saveFormulas(formulas: CustomFormula[]): boolean {
  try {
    localStorage.setItem(FORMULAS_STORAGE_KEY, JSON.stringify(formulas));
    return true;
  } catch {
    return false;
  }
}

/**
 * Parameter hint for the last saved formula called in the input line.
 * Shown automatically when a formula is inserted (e.g. `par(`) or typed directly.
 */
export function getFormulaHint(expression: string, formulas: CustomFormula[]): string | null {
  if (!expression.trim() || formulas.length === 0) return null;
  const escaped = [...formulas]
    .filter((f) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(f.name))
    .sort((a, b) => b.name.length - a.name.length)
    .map((f) => f.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return null;
  const calls = [...expression.matchAll(new RegExp(`\\b(${escaped.join('|')})\\s*\\(`, 'gi'))];
  if (calls.length === 0) return null;
  const last = calls[calls.length - 1][1];
  const formula = formulas.find((f) => f.name.toLowerCase() === last.toLowerCase());
  if (!formula) return null;
  const signature = `${formula.name}(${formula.params.join(', ')})`;
  return formula.description ? `${signature} — ${formula.description}` : signature;
}
