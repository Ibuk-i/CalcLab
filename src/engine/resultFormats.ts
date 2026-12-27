/** Display helpers leave the numeric result and Ans unchanged. */
export function factorLatex(value: number) {
  if (!Number.isInteger(value) || value < 2 || value >= 1e10) return undefined;
  const factors: string[] = [];
  let rest = value;
  for (let p = 2; p * p <= rest; p += p === 2 ? 1 : 2) {
    let count = 0;
    while (rest % p === 0) {
      rest /= p;
      count++;
    }
    if (count) factors.push(count === 1 ? String(p) : p + '^{' + count + '}');
  }
  if (rest > 1) factors.push(String(rest));
  return factors.join(' \\times ');
}

export function dmsLatex(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e7) return undefined;
  // Round once before splitting, carrying 60 seconds into the next minute.
  const ticks = Math.round(Math.abs(value) * 360000000);
  const degrees = Math.floor(ticks / 360000000);
  const minutes = Math.floor(ticks / 6000000) % 60;
  const seconds = (ticks % 6000000) / 100000;
  return (ticks && value < 0 ? '-' : '') + degrees + '^\\circ ' + minutes + "^{\\prime} " + seconds + '^{\\prime\\prime}';
}
