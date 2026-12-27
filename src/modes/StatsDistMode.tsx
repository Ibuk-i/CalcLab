import React, { useMemo, useRef, useState } from 'react';
import { Calculator, Play, Plus, Table2, Trash2 } from 'lucide-react';
import { CoefficientFix, FixPill } from '../components/StepsDrawer';
import { safeScalarExpression } from '../lib/calculationHints';
import { cleanZero, formatNum, math, normalizeOperators } from '../engine/mathEngine';
import {
  binomialCD,
  binomialPD,
  compute1VarStats,
  compute2VarStats,
  computeRegression,
  estimateXHat,
  estimateYHat,
  invNormalCD,
  normalCD,
  normalPD,
  poissonCD,
  poissonPD,
  stdNormalP,
  stdNormalQ,
  stdNormalR,
  xToStandardT,
  type RegModel,
} from '../engine/statsDist';

/* -------------------------------------------------------------------------- */
/*                             9: Statistics Panel                            */
/* -------------------------------------------------------------------------- */

type StatType = '1VAR' | RegModel;
type StatView = 'DATA' | 'SUMMARY' | 'CALC';

const STAT_TYPES: { id: StatType; label: string; short: string; formula?: string }[] = [
  { id: '1VAR', label: '1-Variable', short: '1-Var' },
  { id: 'LINEAR', label: 'Linear (a+bx)', short: 'a+bx', formula: 'y=a+bx' },
  { id: 'QUAD', label: 'Quadratic (a+bx+cx²)', short: 'Quad', formula: 'y=a+bx+cx²' },
  { id: 'LOG', label: 'Logarithmic (a+b·ln(x))', short: 'Log', formula: 'y=a+b·ln(x)' },
  { id: 'EXP', label: 'e-Exponential (a·e^(bx))', short: 'e^bx', formula: 'y=a·e^(bx)' },
  { id: 'AB_EXP', label: 'ab-Exponential (a·b^x)', short: 'a·b^x', formula: 'y=a·b^x' },
  { id: 'PWR', label: 'Power (a·x^b)', short: 'a·x^b', formula: 'y=a·x^b' },
  { id: 'INV', label: 'Inverse (a+b/x)', short: 'a+b/x', formula: 'y=a+b/x' },
];

interface StatRow {
  x: string;
  y: string;
  freq: string;
}

const emptyRow = (): StatRow => ({ x: '', y: '', freq: '' });

const DEFAULT_1VAR_ROWS: StatRow[] = Array.from({ length: 5 }, emptyRow);

const DEFAULT_2VAR_ROWS: StatRow[] = Array.from({ length: 4 }, emptyRow);

export const StatisticsPanel: React.FC = () => {
  const [statType, setStatType] = useState<StatType>('1VAR');
  const [view, setView] = useState<StatView>('DATA');
  const [freqOn, setFreqOn] = useState<boolean>(true);
  const [oneVarRows, setOneVarRows] = useState<StatRow[]>(DEFAULT_1VAR_ROWS);
  const [twoVarRows, setTwoVarRows] = useState<StatRow[]>(DEFAULT_2VAR_ROWS);

  // Calculation screen state
  const [calcExpr, setCalcExpr] = useState<string>('');
  const [calcAns, setCalcAns] = useState<number>(0);
  const [calcResult, setCalcResult] = useState<string>('');
  const [calcError, setCalcError] = useState<string | null>(null);
  const [estInput, setEstInput] = useState<string>('');
  const [normInput, setNormInput] = useState<string>('');
  const exprInputRef = useRef<HTMLInputElement | null>(null);

  const isOneVar = statType === '1VAR';
  const rows = isOneVar ? oneVarRows : twoVarRows;
  const setRows = isOneVar ? setOneVarRows : setTwoVarRows;

  const stats1 = useMemo(() => {
    if (!isOneVar) return null;
    return compute1VarStats(
      oneVarRows
        .filter((r) => r.x.trim() !== '')
        .map((r) => ({
          x: Number(r.x),
          freq: freqOn ? (r.freq.trim() === '' ? 1 : Number(r.freq)) : 1,
        }))
    );
  }, [isOneVar, oneVarRows, freqOn]);

  const valid2VarRows = useMemo(
    () =>
      twoVarRows
        .filter((r) => r.x.trim() !== '' && r.y.trim() !== '')
        .map((r) => ({
          x: Number(r.x),
          y: Number(r.y),
          freq: freqOn ? (r.freq.trim() === '' ? 1 : Number(r.freq)) : 1,
        })),
    [twoVarRows, freqOn]
  );

  const stats2 = useMemo(() => {
    if (isOneVar) return null;
    return compute2VarStats(valid2VarRows);
  }, [isOneVar, valid2VarRows]);

  const regRes = useMemo(() => {
    if (isOneVar) return null;
    return computeRegression(valid2VarRows, statType);
  }, [isOneVar, valid2VarRows, statType]);

  // Build variable map for Calculation Screen recall & expressions
  const statVars = useMemo(() => {
    const vars: Record<string, number> = { Ans: calcAns };
    if (isOneVar && stats1) {
      vars['n'] = stats1.n;
      vars['meanX'] = stats1.mean;
      vars['sumX'] = stats1.sumX;
      vars['sumX2'] = stats1.sumX2;
      vars['varX'] = stats1.popVar;
      vars['sigX'] = stats1.popStd;
      vars['sVarX'] = stats1.sampVar;
      vars['sX'] = stats1.sampStd;
      vars['minX'] = stats1.min;
      vars['Q1'] = stats1.q1;
      vars['Med'] = stats1.med;
      vars['Q3'] = stats1.q3;
      vars['maxX'] = stats1.max;
    } else if (!isOneVar && stats2) {
      vars['n'] = stats2.n;
      vars['meanX'] = stats2.meanX;
      vars['sumX'] = stats2.sumX;
      vars['sumX2'] = stats2.sumX2;
      vars['sumX3'] = stats2.sumX3;
      vars['sumX4'] = stats2.sumX4;
      vars['varX'] = stats2.popVarX;
      vars['sigX'] = stats2.popStdX;
      vars['sVarX'] = stats2.sampVarX;
      vars['sX'] = stats2.sampStdX;
      vars['minX'] = stats2.minX;
      vars['maxX'] = stats2.maxX;
      vars['meanY'] = stats2.meanY;
      vars['sumY'] = stats2.sumY;
      vars['sumY2'] = stats2.sumY2;
      vars['sumXY'] = stats2.sumXY;
      vars['sumX2Y'] = stats2.sumX2Y;
      vars['varY'] = stats2.popVarY;
      vars['sigY'] = stats2.popStdY;
      vars['sVarY'] = stats2.sampVarY;
      vars['sY'] = stats2.sampStdY;
      vars['minY'] = stats2.minY;
      vars['maxY'] = stats2.maxY;
      if (regRes && !('error' in regRes)) {
        vars['a'] = regRes.a;
        vars['b'] = regRes.b;
        if (regRes.c !== undefined) vars['c'] = regRes.c;
        if (regRes.r !== undefined) vars['r'] = regRes.r;
        vars['R2'] = regRes.r2;
      }
    }
    return vars;
  }, [isOneVar, stats1, stats2, regRes, calcAns]);

  const insertToken = (tok: string) => {
    setCalcError(null);
    setCalcExpr((prev) => {
      const next = prev + tok;
      setTimeout(() => {
        exprInputRef.current?.focus();
        exprInputRef.current?.setSelectionRange(next.length, next.length);
      }, 0);
      return next;
    });
  };

  const evaluateStatCalc = (override?: string) => {
    const raw = (override ?? calcExpr).trim();
    if (!raw) return;
    setCalcError(null);
    try {
      // Handle postfix `x▸t` directly
      const tPostfixMatch = raw.match(/^(.+)▸t$/);
      if (tPostfixMatch) {
        if (!stats1) {
          setCalcError('Math ERROR: ▸t requires 1-Var data');
          return;
        }
        const xVal = Number(evalWithScope(tPostfixMatch[1], statVars));
        const t = xToStandardT(xVal, stats1.mean, stats1.popStd);
        if (typeof t === 'object') {
          setCalcError(t.error);
          return;
        }
        const cleaned = cleanZero(t);
        setCalcAns(cleaned);
        setCalcResult(`${raw} = ${formatNum(cleaned, 9)}`);
        return;
      }

      const val = evalWithScope(raw, statVars);
      if (!Number.isFinite(val)) {
        setCalcError('Math ERROR');
        return;
      }
      const cleaned = cleanZero(val);
      setCalcAns(cleaned);
      setCalcResult(`${raw} = ${formatNum(cleaned, 9)}`);
    } catch (e) {
      setCalcError(e instanceof Error ? e.message : 'Syntax ERROR');
    }
  };

  const evalWithScope = (raw: string, vars: Record<string, number>): number => {
    const replaced = raw
      .replace(/x̄/g, 'meanX')
      .replace(/ȳ/g, 'meanY')
      .replace(/Σx²y/g, 'sumX2Y')
      .replace(/Σxy/g, 'sumXY')
      .replace(/Σx⁴/g, 'sumX4')
      .replace(/Σx³/g, 'sumX3')
      .replace(/Σx²/g, 'sumX2')
      .replace(/Σy²/g, 'sumY2')
      .replace(/Σx/g, 'sumX')
      .replace(/Σy/g, 'sumY')
      .replace(/σx²/g, 'varX')
      .replace(/σy²/g, 'varY')
      .replace(/σx/g, 'sigX')
      .replace(/σy/g, 'sigY')
      .replace(/sx²/g, 'sVarX')
      .replace(/sy²/g, 'sVarY')
      .replace(/sx/g, 'sX')
      .replace(/sy/g, 'sY')
      .replace(/R²/g, 'R2');

    const normalized = normalizeOperators(replaced);
    const scope: Record<string, unknown> = {
      ...vars,
      P: (t: number) => stdNormalP(Number(t)),
      Q: (t: number) => stdNormalQ(Number(t)),
      R: (t: number) => stdNormalR(Number(t)),
      ln: (v: number) => math.log(Number(v)),
      log: (base: number, value?: number) => value === undefined ? math.log10(base) : base > 0 && base !== 1 ? math.log(value, base) : NaN,
      yhat: (x: number) => {
        if (!regRes || 'error' in regRes) throw new Error('No regression');
        const y = estimateYHat(regRes, Number(x));
        if (typeof y === 'object') throw new Error(y.error);
        return y;
      },
      xhat: (y: number) => {
        if (!regRes || 'error' in regRes) throw new Error('No regression');
        const xs = estimateXHat(regRes, Number(y));
        if (!Array.isArray(xs)) throw new Error(xs.error);
        return xs[0];
      },
    };
    return Number(math.evaluate(normalized, scope));
  };

  const runEstimateY = () => {
    setCalcError(null);
    if (!regRes || 'error' in regRes) {
      setCalcError('Need valid regression fit');
      return;
    }
    const xVal = Number(estInput);
    const out = estimateYHat(regRes, xVal);
    if (typeof out === 'object') {
      setCalcError(out.error);
      return;
    }
    const cleaned = cleanZero(out);
    setCalcAns(cleaned);
    setCalcResult(`${formatNum(xVal, 6)}ŷ = ${formatNum(cleaned, 9)}`);
  };

  const runEstimateX = () => {
    setCalcError(null);
    if (!regRes || 'error' in regRes) {
      setCalcError('Need valid regression fit');
      return;
    }
    const yVal = Number(estInput);
    const out = estimateXHat(regRes, yVal);
    if (!Array.isArray(out)) {
      setCalcError(out.error);
      return;
    }
    setCalcAns(cleanZero(out[0]));
    if (out.length === 2) {
      setCalcResult(`${formatNum(yVal, 6)}x̂₁=${formatNum(out[0], 7)}, x̂₂=${formatNum(out[1], 7)}`);
    } else {
      setCalcResult(`${formatNum(yVal, 6)}x̂ = ${formatNum(out[0], 9)}`);
    }
  };

  const runNormalHelper = (fn: 'TO_T' | 'P' | 'Q' | 'R') => {
    setCalcError(null);
    const val = Number(normInput);
    if (!Number.isFinite(val)) {
      setCalcError('Invalid input');
      return;
    }
    if (fn === 'TO_T') {
      if (!stats1) {
        setCalcError('▸t requires 1-Var data');
        return;
      }
      const res = xToStandardT(val, stats1.mean, stats1.popStd);
      if (typeof res === 'object') {
        setCalcError(res.error);
        return;
      }
      const cleaned = cleanZero(res);
      setCalcAns(cleaned);
      setNormInput(formatNum(cleaned, 9));
      setCalcResult(`${formatNum(val, 6)}▸t = ${formatNum(cleaned, 9)}`);
      return;
    }
    const out = fn === 'P' ? stdNormalP(val) : fn === 'Q' ? stdNormalQ(val) : stdNormalR(val);
    const cleaned = cleanZero(out);
    setCalcAns(cleaned);
    setCalcResult(`${fn}(${formatNum(val, 6)}) = ${formatNum(cleaned, 6)}`);
  };

  const recallChips = isOneVar
    ? ['n', 'x̄', 'Σx', 'Σx²', 'σx²', 'σx', 'sx²', 'sx', 'minX', 'Q1', 'Med', 'Q3', 'maxX', 'Ans']
    : [
        'n',
        'x̄',
        'Σx',
        'Σx²',
        'σx',
        'sx',
        'ȳ',
        'Σy',
        'Σy²',
        'Σxy',
        'σy',
        'sy',
        'a',
        'b',
        ...(statType === 'QUAD' ? ['c'] : ['r']),
        'Ans',
      ];

  const statCell = (label: string, val: number | undefined, accent = false) => (
    <div
      key={label}
      className={`px-1.5 py-1 rounded border flex items-baseline justify-between gap-1 ${
        accent
          ? 'bg-lab-deep/30 border-lab-border/45 text-lab-light'
          : 'bg-lab-deep border-lab-deep/55 text-lab-light'
      }`}
    >
      <span className={`text-[9.5px] shrink-0 ${accent ? 'text-lab-soft' : 'text-lab-ink'}`}>
        {label}=
      </span>
      <span className="text-[10.5px] font-semibold truncate">
        {val === undefined ? '—' : formatNum(val, 6)}
      </span>
    </div>
  );

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* Top Bar: View Tabs + Freq Toggle */}
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-lab-deep/50">
        <div className="flex items-center gap-1">
          {(
            [
              ['DATA', 'Data', Table2],
              ['SUMMARY', 'Summary', null],
              ['CALC', 'Calc', Calculator],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                view === id
                  ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                  : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
              }`}
            >
              {Icon && <Icon className="w-2.5 h-2.5" />}
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setFreqOn((v) => !v)}
          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border cursor-pointer ${
            freqOn
              ? 'bg-lab-accent/20 text-lab-soft border-lab-accent/50'
              : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
          }`}
        >
          Freq: {freqOn ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* All 8 fx-991EX Stat Types */}
      <div className="grid grid-cols-4 gap-1">
        {STAT_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.label}
            onClick={() => setStatType(t.id)}
            className={`px-1 py-0.5 rounded text-[9.5px] font-semibold border cursor-pointer truncate ${
              statType === t.id
                ? t.id === '1VAR'
                  ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                  : 'bg-lab-imag/25 text-lab-light border-lab-imag/60'
                : 'bg-lab-bar text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            {t.short}
          </button>
        ))}
      </div>

      {/* ========================= VIEW: DATA EDITOR ========================= */}
      {view === 'DATA' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[9.5px] text-lab-ink">
            <span>
              {STAT_TYPES.find((t) => t.id === statType)?.label} ({rows.length} rows)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRows((p) => [...p, { x: '0', y: '0', freq: '1' }])}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-lab-bar/45 text-lab-soft border border-lab-border/50 cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" /> Row
              </button>
              <button
                type="button"
                onClick={() => setRows([{ x: '0', y: '0', freq: '1' }])}
                className="px-1.5 py-0.5 rounded bg-lab-deep/40 text-lab-soft border border-lab-border/50 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
            <div
              className={`grid gap-1 text-[10px] text-lab-ink px-0.5 ${
                isOneVar
                  ? freqOn
                    ? 'grid-cols-[20px_1fr_64px_22px]'
                    : 'grid-cols-[20px_1fr_22px]'
                  : freqOn
                    ? 'grid-cols-[20px_1fr_1fr_54px_22px]'
                    : 'grid-cols-[20px_1fr_1fr_22px]'
              }`}
            >
              <span>#</span>
              <span>x</span>
              {!isOneVar && <span>y</span>}
              {freqOn && <span>Freq</span>}
              <span />
            </div>

            {rows.map((row, idx) => (
              <div
                key={idx}
                className={`grid gap-1 items-center ${
                  isOneVar
                    ? freqOn
                      ? 'grid-cols-[20px_1fr_64px_22px]'
                      : 'grid-cols-[20px_1fr_22px]'
                    : freqOn
                      ? 'grid-cols-[20px_1fr_1fr_54px_22px]'
                      : 'grid-cols-[20px_1fr_1fr_22px]'
                }`}
              >
                <span className="text-[9.5px] text-lab-muted text-right pr-0.5">{idx + 1}</span>
                <input
                  type="text"
                  value={row.x}
                  onChange={(e) =>
                    setRows((p) => p.map((r, i) => (i === idx ? { ...r, x: e.target.value } : r)))
                  }
                  onFocus={(e) => e.target.select()}
                  className="w-full min-w-0 px-1.5 py-0.5 rounded bg-lab-deep border border-lab-border/60 text-lab-light text-[11px] outline-none focus:border-lab-ink"
                />
                {!isOneVar && (
                  <input
                    type="text"
                    value={row.y}
                    onChange={(e) =>
                      setRows((p) => p.map((r, i) => (i === idx ? { ...r, y: e.target.value } : r)))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-lab-deep border border-lab-border/60 text-lab-light text-[11px] outline-none focus:border-lab-ink"
                  />
                )}
                {freqOn && (
                  <input
                    type="text"
                    value={row.freq}
                    onChange={(e) =>
                      setRows((p) => p.map((r, i) => (i === idx ? { ...r, freq: e.target.value } : r)))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-lab-deep border border-lab-border/50 text-lab-light text-[11px] outline-none focus:border-lab-accent"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setRows((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : p))}
                  className="text-lab-alpha hover:text-lab-soft cursor-pointer flex justify-center"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setView('SUMMARY')}
              className="flex-1 py-1 rounded bg-lab-action/30 hover:bg-lab-action/45 border border-lab-ink/50 text-lab-light font-bold text-[10.5px] cursor-pointer"
            >
              View Summary Stats
            </button>
            <button
              type="button"
              onClick={() => setView('CALC')}
              className="flex-1 py-1 rounded bg-lab-base/25 hover:bg-lab-base/40 border border-lab-base/50 text-lab-light font-bold text-[10.5px] cursor-pointer"
            >
              Calc Screen
            </button>
          </div>
        </div>
      )}

      {/* ========================= VIEW: SUMMARY ========================= */}
      {view === 'SUMMARY' && (
        <div className="space-y-1.5">
          {isOneVar ? (
            stats1 ? (
              <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto pr-0.5">
                {statCell('n', stats1.n)}
                {statCell('x̄', stats1.mean)}
                {statCell('Σx', stats1.sumX)}
                {statCell('Σx²', stats1.sumX2)}
                {statCell('σx²', stats1.popVar)}
                {statCell('σx', stats1.popStd)}
                {statCell('sx²', stats1.sampVar)}
                {statCell('sx', stats1.sampStd)}
                {statCell('min', stats1.min)}
                {statCell('Q1', stats1.q1)}
                {statCell('Med', stats1.med)}
                {statCell('Q3', stats1.q3)}
                {statCell('max', stats1.max)}
              </div>
            ) : (
              <div className="text-lab-alpha text-[10.5px] p-2 rounded bg-lab-deep border border-lab-border/50">
                No valid 1-Var data.
              </div>
            )
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {/* Regression Equation Card */}
              <div className="p-2 rounded bg-lab-deep border border-lab-border/50 space-y-1">
                {!regRes || 'error' in regRes ? (
                  <span className="text-lab-alpha text-[10.5px]">
                    {regRes && 'error' in regRes ? regRes.error : 'No valid data'}
                  </span>
                ) : (
                  <>
                    <div className="text-lab-light font-bold text-[10.5px] break-all">
                      {regRes.equation}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {statCell('a', regRes.a, true)}
                      {statCell('b', regRes.b, true)}
                      {regRes.c !== undefined && statCell('c', regRes.c, true)}
                      {regRes.r !== undefined && statCell('r', regRes.r, true)}
                      {statCell('R²', regRes.r2, true)}
                    </div>
                  </>
                )}
              </div>

              {/* Paired 2-Var Summary */}
              {stats2 && (
                <div className="grid grid-cols-2 gap-1">
                  {statCell('n', stats2.n)}
                  {statCell('Σxy', stats2.sumXY)}
                  {statCell('x̄', stats2.meanX)}
                  {statCell('ȳ', stats2.meanY)}
                  {statCell('Σx', stats2.sumX)}
                  {statCell('Σy', stats2.sumY)}
                  {statCell('Σx²', stats2.sumX2)}
                  {statCell('Σy²', stats2.sumY2)}
                  {statCell('σx²', stats2.popVarX)}
                  {statCell('σy²', stats2.popVarY)}
                  {statCell('σx', stats2.popStdX)}
                  {statCell('σy', stats2.popStdY)}
                  {statCell('sx²', stats2.sampVarX)}
                  {statCell('sy²', stats2.sampVarY)}
                  {statCell('sx', stats2.sampStdX)}
                  {statCell('sy', stats2.sampStdY)}
                  {statCell('min(x)', stats2.minX)}
                  {statCell('max(x)', stats2.maxX)}
                  {statCell('min(y)', stats2.minY)}
                  {statCell('max(y)', stats2.maxY)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================= VIEW: CALC SCREEN ========================= */}
      {view === 'CALC' && (
        <div className="space-y-2">
          {/* Expression Input */}
          <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/60 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                ref={exprInputRef}
                type="text"
                value={calcExpr}
                onChange={(e) => { setCalcExpr(e.target.value); setCalcError(null); setCalcResult(''); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    evaluateStatCalc();
                  }
                }}
                placeholder={isOneVar ? 'e.g. (2 - x̄)/σx or P(Ans)' : 'e.g. a + b×10 or Σxy/n'}
                className="flex-1 min-w-0 px-2 py-1 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-[11px] outline-none focus:border-lab-ink"
              />
              <button
                type="button"
                onClick={() => evaluateStatCalc()}
                className="px-2 py-1 rounded bg-lab-action/80 hover:bg-lab-action-hover text-lab-light font-bold text-[10.5px] cursor-pointer flex items-center gap-0.5 shrink-0"
              >
                <Play className="w-2.5 h-2.5" /> =
              </button>
            </div>
            <div className="text-lab-alpha text-[10px] empty:hidden">{calcError}
              <FixPill expression={calcExpr} error={calcError} mode="Statistics" onApply={fixed=>{
                if(!safeScalarExpression(fixed,['P','Q','R','yhat','xhat']) ||
                  !Number.isFinite(evalWithScope(fixed,statVars))) throw new Error('The correction could not be verified.');
                setCalcExpr(fixed);setCalcError(null);setCalcResult('');
              }}/>
            </div>
            {calcResult && !calcError && (
              <div className="text-lab-soft font-bold text-[11px] border-t border-lab-deep/40 pt-1 break-all">
                {calcResult}
              </div>
            )}
          </div>

          {/* Recall Stats Variables */}
          <div className="flex flex-wrap gap-1">
            {recallChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => insertToken(chip)}
                className="px-1.5 py-0.5 rounded bg-lab-bar/40 hover:bg-lab-frame/55 text-lab-soft border border-lab-border/55 text-[9.5px] cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Mode-Specific Calculators: Normal Dist (1-Var) or x̂ / ŷ Estimates (2-Var) */}
          {isOneVar ? (
            <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/50 space-y-1.5">
              <div className="text-[9.5px] text-lab-soft font-bold">
                Normal Dist Variates (fx-991EX p. 23)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-lab-ink shrink-0">x / t =</span>
                <input
                  type="text"
                  value={normInput}
                  onChange={(e) => setNormInput(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => runNormalHelper('TO_T')}
                  title="Standardize x → t = (x - x̄) / σx"
                  className="px-2 py-0.5 rounded bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-soft border border-lab-accent/45 text-[10px] font-bold cursor-pointer"
                >
                  ▸t
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['P', 'Q', 'R'] as const).map((fn) => (
                  <button
                    key={fn}
                    type="button"
                    onClick={() => runNormalHelper(fn)}
                    className="py-1 rounded bg-lab-bar/40 hover:bg-lab-frame/55 text-lab-light border border-lab-border/50 text-[10px] font-bold cursor-pointer"
                  >
                    {fn}(t)
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/50 space-y-1.5">
              <div className="text-[9.5px] text-lab-soft font-bold">
                Regression Estimates (x̂, ŷ)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-lab-ink shrink-0">val =</span>
                <input
                  type="text"
                  value={estInput}
                  onChange={(e) => setEstInput(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={runEstimateY}
                  className="px-2 py-0.5 rounded bg-lab-imag/35 hover:bg-lab-imag/50 text-lab-light border border-lab-imag/50 text-[10.5px] font-bold cursor-pointer"
                >
                  ŷ
                </button>
                <button
                  type="button"
                  onClick={runEstimateX}
                  className="px-2 py-0.5 rounded bg-lab-base/30 hover:bg-lab-base/45 text-lab-light border border-lab-base/50 text-[10.5px] font-bold cursor-pointer"
                >
                  {statType === 'QUAD' ? 'x̂₁,x̂₂' : 'x̂'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                           10: Distribution Panel                           */
/* -------------------------------------------------------------------------- */

type DistType = 'NORM_PD' | 'NORM_CD' | 'INV_NORM' | 'BINOM_PD' | 'BINOM_CD' | 'POISS_PD' | 'POISS_CD';
type DistInputMode = 'VARIABLE' | 'LIST';

const DIST_ITEMS: { id: DistType; label: string; supportsList: boolean }[] = [
  { id: 'NORM_PD', label: 'Norm PD', supportsList: false },
  { id: 'NORM_CD', label: 'Norm CD', supportsList: false },
  { id: 'INV_NORM', label: 'Inv Norm', supportsList: false },
  { id: 'BINOM_PD', label: 'Binom PD', supportsList: true },
  { id: 'BINOM_CD', label: 'Binom CD', supportsList: true },
  { id: 'POISS_PD', label: 'Poiss PD', supportsList: true },
  { id: 'POISS_CD', label: 'Poiss CD', supportsList: true },
];

const MAX_LIST_ROWS = 45; // Casio fx-991EX p.32

export const DistributionPanel: React.FC = () => {
  const [dist, setDist] = useState<DistType>('NORM_CD');
  const [inputMode, setInputMode] = useState<DistInputMode>('VARIABLE');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [p3, setP3] = useState('');
  const [p4, setP4] = useState('');
  const [xList, setXList] = useState<string[]>(['']);

  const meta = DIST_ITEMS.find((d) => d.id === dist)!;
  const useList = meta.supportsList && inputMode === 'LIST';

  const selectDist = (id: DistType) => {
    setDist(id);
    setP1('');
    setP2('');
    setP3('');
    setP4('');
  };

  // Evaluate single Variable mode result
  const result = useMemo(() => {
    if ([p1, p2, p3, p4].every((v) => !v.trim())) return null;
    const a = Number(p1);
    const b = Number(p2);
    const c = Number(p3);
    const d = Number(p4);
    if (dist === 'NORM_PD') {
      if (!p1.trim() || !p2.trim() || !p3.trim() || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || b <= 0) {
        return { error: 'Math ERROR: σ > 0 required' };
      }
      return { value: formatNum(normalPD(a, c, b), 10) };
    }
    if (dist === 'NORM_CD') {
      if (!p1.trim() || !p2.trim() || !p3.trim() || !p4.trim() || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d) || c <= 0) {
        return { error: 'Math ERROR: σ > 0 required' };
      }
      if (a > b) return { error: 'Math ERROR: Lower must not exceed Upper' };
      return { value: formatNum(normalCD(a, b, d, c), 10) };
    }
    if (dist === 'INV_NORM') {
      if (!p1.trim() || !p2.trim() || !p3.trim() || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || b <= 0 || a <= 0 || a >= 1) {
        return { error: 'Math ERROR: 0 < Area < 1, σ > 0' };
      }
      return { value: formatNum(invNormalCD(a, c, b), 10) };
    }
    if (dist === 'BINOM_PD' || dist === 'BINOM_CD') {
      if (!p2.trim() || !p3.trim() || !p1.trim() || !Number.isFinite(b) || !Number.isSafeInteger(b) || b < 0 || !Number.isFinite(c) || c < 0 || c > 1) {
        return { error: 'Math ERROR: N ≥ 0 int, 0 ≤ p ≤ 1' };
      }
      if (!Number.isFinite(a) || !Number.isSafeInteger(a) || a < 0 || a > b) {
        return { error: 'Range ERROR: 0 ≤ x ≤ N integer' };
      }
      const val = dist === 'BINOM_PD' ? binomialPD(a, b, c) : binomialCD(a, b, c);
      return Number.isFinite(val) ? { value: formatNum(val, 10) } : { error: 'Range ERROR: values too large' };
    }
    // POISS_PD / POISS_CD
    if (!p1.trim() || !p2.trim() || !Number.isFinite(b) || b <= 0) {
      return { error: 'Math ERROR: λ > 0 required' };
    }
    if (!Number.isFinite(a) || !Number.isSafeInteger(a) || a < 0) {
      return { error: 'Range ERROR: x ≥ 0 integer' };
    }
    const val = dist === 'POISS_PD' ? poissonPD(a, b) : poissonCD(a, b);
    return Number.isFinite(val) ? { value: formatNum(val, 10) } : { error: 'Range ERROR: values too large' };
  }, [dist, p1, p2, p3, p4]);

  // Evaluate List mode P column for Binomial / Poisson (manual pp. 32–33)
  const listResults = useMemo(() => {
    if (!useList) return [];
    const nOrLambda = Number(p2);
    const pVal = Number(p3);
    const paramsReady = p2.trim() !== '' && (dist.startsWith('POISS') || p3.trim() !== '');
    return xList.map((raw) => {
      if (raw.trim() === '' || !paramsReady) return '';
      const x = Number(raw);
      if (dist === 'BINOM_PD' || dist === 'BINOM_CD') {
        if (!Number.isFinite(nOrLambda) || !Number.isSafeInteger(nOrLambda) || nOrLambda < 0 || !Number.isFinite(pVal) || pVal < 0 || pVal > 1) {
          return 'ERROR';
        }
        if (!Number.isFinite(x) || !Number.isSafeInteger(x) || x < 0 || x > nOrLambda) {
          return 'ERROR';
        }
        const res = dist === 'BINOM_PD' ? binomialPD(x, nOrLambda, pVal) : binomialCD(x, nOrLambda, pVal);
        return Number.isFinite(res) ? formatNum(res, 10) : 'ERROR';
      }
      // Poisson
      if (!Number.isFinite(nOrLambda) || nOrLambda <= 0) return 'ERROR';
      if (!Number.isFinite(x) || !Number.isSafeInteger(x) || x < 0) return 'ERROR';
      const res = dist === 'POISS_PD' ? poissonPD(x, nOrLambda) : poissonCD(x, nOrLambda);
      return Number.isFinite(res) ? formatNum(res, 10) : 'ERROR';
    });
  }, [useList, dist, xList, p2, p3]);

  const fieldsByDist: Record<DistType, { label: string; value: string; set: (v: string) => void }[]> = {
    NORM_PD: [
      { label: 'x', value: p1, set: setP1 },
      { label: 'σ', value: p2, set: setP2 },
      { label: 'μ', value: p3, set: setP3 },
    ],
    NORM_CD: [
      { label: 'Lower', value: p1, set: setP1 },
      { label: 'Upper', value: p2, set: setP2 },
      { label: 'σ', value: p3, set: setP3 },
      { label: 'μ', value: p4, set: setP4 },
    ],
    INV_NORM: [
      { label: 'Area (Left)', value: p1, set: setP1 },
      { label: 'σ', value: p2, set: setP2 },
      { label: 'μ', value: p3, set: setP3 },
    ],
    BINOM_PD: [
      ...(!useList ? [{ label: 'x', value: p1, set: setP1 }] : []),
      { label: 'N (trials)', value: p2, set: setP2 },
      { label: 'p (prob)', value: p3, set: setP3 },
    ],
    BINOM_CD: [
      ...(!useList ? [{ label: 'x', value: p1, set: setP1 }] : []),
      { label: 'N (trials)', value: p2, set: setP2 },
      { label: 'p (prob)', value: p3, set: setP3 },
    ],
    POISS_PD: [
      ...(!useList ? [{ label: 'x', value: p1, set: setP1 }] : []),
      { label: 'λ (mean)', value: p2, set: setP2 },
    ],
    POISS_CD: [
      ...(!useList ? [{ label: 'x', value: p1, set: setP1 }] : []),
      { label: 'λ (mean)', value: p2, set: setP2 },
    ],
  };

  const fields = fieldsByDist[dist];

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* All 7 Distributions */}
      <div className="flex flex-wrap gap-1">
        {DIST_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectDist(item.id)}
            className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
              dist === item.id
                ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Variable vs List Mode Switcher (Binomial / Poisson) */}
      {meta.supportsList && (
        <div className="flex items-center justify-between gap-2 bg-lab-bar px-2 py-1 rounded border border-lab-deep/50">
          <span className="text-[9.5px] text-lab-ink">Input Method:</span>
          <div className="flex gap-1">
            {(['VARIABLE', 'LIST'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                  inputMode === m
                    ? 'bg-lab-base/25 text-lab-light border-lab-base/60'
                    : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
                }`}
              >
                {m === 'LIST' ? '1: List' : '2: Variable'}
              </button>
            ))}
          </div>
        </div>
      )}

      {dist === 'INV_NORM' && (
        <div className="text-[9.5px] text-lab-soft">
          Tail setting: Left tail (matches Casio fx-991EX p. 31)
        </div>
      )}

      {/* Parameters */}
      <div className={`grid gap-1.5 ${fields.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {fields.map((f) => (
          <div key={f.label}>
            <label className="block text-[9.5px] text-lab-ink mb-0.5">{f.label}</label>
            <input
              type="text"
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder="0"
              className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light text-[11px] outline-none placeholder:text-lab-muted focus:border-lab-ink"
            />
          </div>
        ))}
      </div>

      {/* Variable Result OR List Table with P column */}
      {useList ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[9.5px] text-lab-ink">
            <span>
              List ({xList.length}/{MAX_LIST_ROWS})
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={xList.length >= MAX_LIST_ROWS}
                onClick={() => setXList((p) => [...p, ''])}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-lab-bar/45 text-lab-soft border border-lab-border/50 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-2.5 h-2.5" /> Row
              </button>
              <button
                type="button"
                onClick={() => setXList([''])}
                className="px-1.5 py-0.5 rounded bg-lab-deep/40 text-lab-soft border border-lab-border/50 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-36 overflow-y-auto rounded bg-lab-deep border border-lab-border/55 divide-y divide-lab-deep/70">
            <div className="grid grid-cols-[22px_1fr_1fr_22px] gap-1 px-1.5 py-1 text-[10px] text-lab-ink bg-lab-bar sticky top-0">
              <span>#</span>
              <span>x</span>
              <span className="text-right text-lab-base">P</span>
              <span />
            </div>
            {xList.map((rawX, idx) => {
              const pStr = listResults[idx];
              const isErr = pStr === 'ERROR';
              return (
                <div
                  key={idx}
                  className="grid grid-cols-[22px_1fr_1fr_22px] gap-1 px-1.5 py-0.5 items-center"
                >
                  <span className="text-[9.5px] text-lab-muted">{idx + 1}</span>
                  <input
                    type="text"
                    value={rawX}
                    onChange={(e) =>
                      setXList((p) => p.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-[11px] outline-none placeholder:text-lab-muted focus:border-lab-ink"
                  />
                  <span
                    className={`text-right text-[11px] font-semibold truncate ${
                      isErr ? 'text-lab-alpha' : 'text-lab-soft'
                    }`}
                  >
                    {pStr}
                  </span>
                  <button
                    type="button"
                    onClick={() => setXList((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : p))}
                    className="text-lab-alpha hover:text-lab-soft cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-2 rounded bg-lab-deep border border-lab-border/50 flex justify-between items-center gap-2">
          <span className="text-lab-ink">p =</span>
          {result === null ? (
            <span className="text-lab-muted text-[11px]">—</span>
          ) : 'error' in result ? (
            <span className="text-lab-alpha text-[10.5px] font-semibold">{result.error}</span>
          ) : (
            <span className="text-lab-light font-bold text-sm">{result.value}</span>
          )}
          <CoefficientFix values={fields.map(f=>f.value)} mode={dist+' '+fields.map(f=>f.label).join(', ')}
            error={result && 'error' in result && result.error?.includes('Math ERROR')?result.error:null}
            onChange={values=>{
              if (values.some(v=>Math.abs(Number(v))>100000) && /^(BINOM|POISS)/.test(dist))
                throw new Error('The suggested counts are too large.');
              fields.forEach((field,i)=>field.set(values[i]));
            }}/>
        </div>
      )}
    </div>
  );
};
