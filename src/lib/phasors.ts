export interface Phasor {
  label: string;
  real: number;
  imag: number;
  color?: string;
  unit?: string;
}

export function polar({ real, imag }: Phasor) {
  const magnitude = Math.hypot(real, imag);
  return { magnitude, angleDeg: magnitude ? (Math.atan2(imag, real) * 180) / Math.PI : 0 };
}

export function phaseArc(points: ReturnType<typeof polar>[]) {
  const pair = points.length === 2;
  const first = points[0];
  const last = pair ? points[1] : first;
  if (!first?.magnitude || !last.magnitude) return null;
  const start = pair ? first.angleDeg : 0;
  let delta = last.angleDeg - start;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  const xy = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    return [32 * Math.cos(t), -32 * Math.sin(t)].join(' ');
  };
  return { delta, path: `M ${xy(start)} A 32 32 0 0 ${delta < 0 ? 1 : 0} ${xy(last.angleDeg)}` };
}
