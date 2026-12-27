import type { StepByStepResult } from './aiHelper';
export function reportText(expression: string, latex: string, steps?: StepByStepResult | null) {
  const fence = '`'.repeat(1 + Math.max(0, ...Array.from(expression.matchAll(/`+/g), (m) => m[0].length)));
  const lines = ['**Expression:** ' + fence + expression + fence, '**Result:** $' + latex + '$'];
  if (steps)
    lines.push(
      '**Steps**',
      ...steps.steps.map((s, i) => i + 1 + '. ' + s.explanation + ' $' + s.latex + '$'),
      '**Final:** $' + steps.finalLatex + '$',
    );
  return lines.join('\n\n');
}
