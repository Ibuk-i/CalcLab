// Single-character editing boundaries keep keypad, taps and cursor offsets aligned.
// Only the grouped arithmetic form is passed to the calculator engine.
export const OPEN = '⟦', BAR = '⁄', CLOSE = '⟧';

export function arithmetic(input: string) {
  return input.replaceAll(OPEN, '((').replaceAll(BAR, ')/(').replaceAll(CLOSE, '))');
}

export function fractions(input: string) {
  const stack: { start: number; bar: number }[] = [];
  const result: { start: number; bar: number; end: number }[] = [];
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === OPEN) stack.push({ start: i, bar: -1 });
    if (c === BAR && stack.length) stack[stack.length - 1].bar = i;
    if (c === CLOSE) {
      const part = stack.pop();
      if (part && part.bar > part.start) result.push({ ...part, end: i });
    }
  }
  return result; // innermost first
}

export function addFraction(before: string, after: string) {
  // Wrap the current sum, stopping at a surrounding slot, argument or open group.
  let start = before.length;
  if (!/[+−×÷*/^,(-]$/.test(before)) {
    let depth = 0;
    while (start) {
      const c = before[start - 1];
      if (!depth && [OPEN, BAR, '(', ','].includes(c)) break;
      if (c === ')' || c === CLOSE) depth++;
      if (c === '(' || c === OPEN) depth--;
      start--;
    }
  }
  const top = before.slice(start);
  return {
    text: before.slice(0, start) + OPEN + top + BAR + CLOSE + after,
    cursor: top ? before.length + 2 : start + 1,
  };
}

export function vertical(input: string, pos: number, up: boolean) {
  const groups = fractions(input);
  const inside = groups.filter(f => f.start < pos && pos <= f.end);
  const target = inside.find(f => up ? pos > f.bar : pos <= f.bar);
  if (!target) return inside.length ? pos : undefined;
  const { start, bar, end } = target;
  const [from, last, to, limit] = up ? [bar + 1, end, start + 1, bar] : [start + 1, bar, bar + 1, end];
  if (pos === last) return limit;
  const next = Math.min(to + pos - from, limit);
  const nested = groups.find(f => f.start >= to && f.start < next && next <= f.end);
  return nested ? nested.start : next;
}

export function erase(input: string, pos: number) {
  const index = pos - 1;
  const group = fractions(input).find(f => [f.start, f.bar, f.end].includes(index));
  if (group) {
    const { start, bar, end } = group;
    if (bar === start + 1 && end === bar + 1)
      return { text: input.slice(0, start) + input.slice(end + 1), cursor: start };
    if (index === bar && pos === end)
      return { text: input.slice(0, start) + input.slice(start + 1, bar) + input.slice(end + 1), cursor: bar - 1 };
    return { text: input, cursor: index };
  }
  return { text: input.slice(0, index) + input.slice(pos), cursor: index };
}
