import { formatNum } from './mathEngine'

export function buildRangeXList(
  startStr: string,
  endStr: string,
  stepStr: string,
  maxRows: number,
): { list: string[]; error?: string } {
  const s = Number(startStr.replaceAll('−', '-'))
  const e = Number(endStr.replaceAll('−', '-'))
  const st = Number(stepStr.replaceAll('−', '-'))
  if (
    !startStr.trim() ||
    !endStr.trim() ||
    !Number.isFinite(s) ||
    !Number.isFinite(e) ||
    !Number.isFinite(st) ||
    st === 0
  ) {
    return { list: [], error: 'Syntax ERROR: check Start, End, Step' }
  }
  const absStep = Math.abs(st)
  const dir = e >= s ? 1 : -1
  const count = Math.floor(Math.abs(e - s) / absStep + 1e-9) + 1
  if (count > maxRows) {
    return { list: [], error: `Range ERROR: exceeds max ${maxRows} rows` }
  }
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    const x = s + dir * i * absStep
    const cleanX = Math.abs(x) <= Number.EPSILON * Math.abs(s) ? 0 : x
    out.push(String(Number(cleanX.toPrecision(15))))
  }
  return { list: out }
}

export function solveRatio(form: 'X_LEFT' | 'X_RIGHT', a: string, b: string, other: string) {
  if (!a.trim() || !b.trim() || !other.trim()) return null
  const A = Number(a.replaceAll('−', '-'))
  const B = Number(b.replaceAll('−', '-'))
  const O = Number(other.replaceAll('−', '-'))
  if (!Number.isFinite(A) || !Number.isFinite(B) || !Number.isFinite(O)) {
    return { error: 'Syntax ERROR' }
  }
  // Casio fx-991EX p. 30: Math ERROR occurs if ANY coefficient is 0
  if (A === 0 || B === 0 || O === 0) {
    return { error: 'Math ERROR (coefficient cannot be 0)' }
  }
  if (form === 'X_LEFT') {
    // A : B = X : D => X = (A * D) / B
    return { value: formatNum((A * O) / B, 9) }
  }
  // A : B = C : X => X = (B * C) / A
  return { value: formatNum((B * O) / A, 9) }
}

export function rollDie(random = Math.random) {
  return Math.floor(random() * 6) + 1
}

export function tossCoin(random = Math.random) {
  return random() < 0.5 ? 'H' : 'T'
}
