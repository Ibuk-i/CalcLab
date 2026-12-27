const seriesValues = {
  E12: [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82],
  E24: [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91],
};

export function formatComponent(value: number, unit = '') {
  const prefixes = ['p', 'n', 'μ', 'm', '', 'k', 'M', 'G'];
  const group = Math.max(-4, Math.min(3, Math.floor(Math.log10(value) / 3)));
  return (Number((value / 10 ** (group * 3)).toPrecision(12)) + ' ' + prefixes[group + 4] + unit).trim();
}

export function snapToStandardValue(value: number, series: 'E12' | 'E24' = 'E24') {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError('Enter a positive finite value.');
  const decade = Math.floor(Math.log10(value));
  // Construct decimal values directly to avoid rounding e.g. 47 * 1e-9.
  const candidates = [decade - 1, decade, decade + 1].flatMap((d) =>
    seriesValues[series].map((n) => Number(n + 'e' + (d - 1))),
  );
  const upper = candidates.find((n) => n >= value);
  const lower = candidates.reverse().find((n) => n <= value);
  if (!lower || !upper || !Number.isFinite(upper)) throw new RangeError('Outside the component range.');
  const nearest = value <= lower + (upper - lower) / 2 ? lower : upper;
  return {
    nearest,
    formatted: formatComponent(nearest),
    percentError: ((nearest - value) / value) * 100,
    lower,
    upper,
  };
}
