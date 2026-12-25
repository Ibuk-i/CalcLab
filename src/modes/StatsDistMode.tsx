import React, { useMemo, useRef, useState } from 'react';
import { Calculator, Play, Plus, Table2, Trash2 } from 'lucide-react';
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

const DEFAULT_1VAR_ROWS: StatRow[] = [
  { x: '1', y: '0', freq: '1' },
  { x: '2', y: '0', freq: '2' },
  { x: '3', y: '0', freq: '3' },
  { x: '4', y: '0', freq: '2' },
  { x: '5', y: '0', freq: '1' },
];

const DEFAULT_2VAR_ROWS: StatRow[] = [
  { x: '20', y: '3150', freq: '1' },
  { x: '110', y: '7310', freq: '1' },
  { x: '200', y: '8800', freq: '1' },
  { x: '290', y: '9310', freq: '1' },
];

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
  const [estInput, setEstInput] = useState<string>('160');
  const [normInput, setNormInput] = useState<string>('2');
  const exprInputRef = useRef<HTMLInputElement | null>(null);

  const isOneVar = statType === '1VAR';
  const rows = isOneVar ? oneVarRows : twoVarRows;
  const setRows = isOneVar ? setOneVarRows : setTwoVarRows;

  const stats1 = useMemo(() => {
    if (!isOneVar) return null;
    return compute1VarStats(
      oneVarRows.map((r) => ({
        x: Number(r.x),
        freq: freqOn ? Number(r.freq) : 1,
      }))
    );
  }, [isOneVar, oneVarRows, freqOn]);

  const stats2 = useMemo(() => {
    if (isOneVar) return null;
    return compute2VarStats(
      twoVarRows.map((r) => ({
        x: Number(r.x),
        y: Number(r.y),
        freq: freqOn ? Number(r.freq) : 1,
      }))
    );
  }, [isOneVar, twoVarRows, freqOn]);

  const regRes = useMemo(() => {
    if (isOneVar) return null;
    return computeRegression(
      twoVarRows.map((r) => ({
        x: Number(r.x),
        y: Number(r.y),
        freq: freqOn ? Number(r.freq) : 1,
      })),
      statType
    );
  }, [isOneVar, twoVarRows, statType, freqOn]);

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
      log: (v: number, b?: number) => (b !== undefined ? math.log(Number(v), Number(b)) : math.log10(Number(v))),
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
          ? 'bg-violet-950/30 border-violet-700/45 text-violet-100'
          : 'bg-[#07100c] border-emerald-900/55 text-emerald-100'
      }`}
    >
      <span className={`text-[9.5px] shrink-0 ${accent ? 'text-violet-300' : 'text-emerald-500'}`}>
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
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-emerald-900/50">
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
                  ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60'
                  : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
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
              ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
              : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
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
                  ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60'
                  : 'bg-violet-500/25 text-violet-100 border-violet-400/60'
                : 'bg-[#0b1612] text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
            }`}
          >
            {t.short}
          </button>
        ))}
      </div>

      {/* ========================= VIEW: DATA EDITOR ========================= */}
      {view === 'DATA' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[9.5px] text-emerald-500">
            <span>
              {STAT_TYPES.find((t) => t.id === statType)?.label} ({rows.length} rows)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRows((p) => [...p, { x: '0', y: '0', freq: '1' }])}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-900/45 text-emerald-200 border border-emerald-700/50 cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" /> Row
              </button>
              <button
                type="button"
                onClick={() => setRows([{ x: '0', y: '0', freq: '1' }])}
                className="px-1.5 py-0.5 rounded bg-rose-950/40 text-rose-300 border border-rose-800/50 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
            <div
              className={`grid gap-1 text-[10px] text-emerald-500 px-0.5 ${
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
                <span className="text-[9.5px] text-emerald-700 text-right pr-0.5">{idx + 1}</span>
                <input
                  type="text"
                  value={row.x}
                  onChange={(e) =>
                    setRows((p) => p.map((r, i) => (i === idx ? { ...r, x: e.target.value } : r)))
                  }
                  onFocus={(e) => e.target.select()}
                  className="w-full min-w-0 px-1.5 py-0.5 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
                />
                {!isOneVar && (
                  <input
                    type="text"
                    value={row.y}
                    onChange={(e) =>
                      setRows((p) => p.map((r, i) => (i === idx ? { ...r, y: e.target.value } : r)))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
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
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-[#07100c] border border-amber-800/50 text-amber-100 text-[11px] outline-none focus:border-amber-400"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setRows((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : p))}
                  className="text-rose-400/80 hover:text-rose-300 cursor-pointer flex justify-center"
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
              className="flex-1 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/50 text-emerald-100 font-bold text-[10.5px] cursor-pointer"
            >
              View Summary Stats
            </button>
            <button
              type="button"
              onClick={() => setView('CALC')}
              className="flex-1 py-1 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 text-sky-100 font-bold text-[10.5px] cursor-pointer"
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
              <div className="text-rose-400 text-[10.5px] p-2 rounded bg-[#07100c] border border-rose-900/50">
                No valid 1-Var data.
              </div>
            )
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {/* Regression Equation Card */}
              <div className="p-2 rounded bg-[#07100c] border border-violet-700/50 space-y-1">
                {!regRes || 'error' in regRes ? (
                  <span className="text-rose-400 text-[10.5px]">
                    {regRes && 'error' in regRes ? regRes.error : 'No valid data'}
                  </span>
                ) : (
                  <>
                    <div className="text-violet-100 font-bold text-[10.5px] break-all">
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
          <div className="bg-[#07100c] p-2 rounded-lg border border-emerald-800/60 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                ref={exprInputRef}
                type="text"
                value={calcExpr}
                onChange={(e) => setCalcExpr(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    evaluateStatCalc();
                  }
                }}
                placeholder={isOneVar ? 'e.g. (2 - x̄)/σx or P(Ans)' : 'e.g. a + b×10 or Σxy/n'}
                className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0c1914] border border-emerald-700/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={() => evaluateStatCalc()}
                className="px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-bold text-[10.5px] cursor-pointer flex items-center gap-0.5 shrink-0"
              >
                <Play className="w-2.5 h-2.5" /> =
              </button>
            </div>
            {calcError && <div className="text-rose-400 text-[10px]">{calcError}</div>}
            {calcResult && !calcError && (
              <div className="text-emerald-200 font-bold text-[11px] border-t border-emerald-900/40 pt-1 break-all">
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
                className="px-1.5 py-0.5 rounded bg-emerald-900/40 hover:bg-emerald-800/55 text-emerald-200 border border-emerald-800/55 text-[9.5px] cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Mode-Specific Calculators: Normal Dist (1-Var) or x̂ / ŷ Estimates (2-Var) */}
          {isOneVar ? (
            <div className="bg-[#07100c] p-2 rounded-lg border border-sky-800/50 space-y-1.5">
              <div className="text-[9.5px] text-sky-300 font-bold">
                Normal Dist Variates (fx-991EX p. 23)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-emerald-500 shrink-0">x / t =</span>
                <input
                  type="text"
                  value={normInput}
                  onChange={(e) => setNormInput(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0c1914] border border-sky-800/60 text-sky-100 text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => runNormalHelper('TO_T')}
                  title="Standardize x → t = (x - x̄) / σx"
                  className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-500/45 text-[10px] font-bold cursor-pointer"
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
                    className="py-1 rounded bg-sky-900/40 hover:bg-sky-800/55 text-sky-100 border border-sky-700/50 text-[10px] font-bold cursor-pointer"
                  >
                    {fn}(t)
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-[#07100c] p-2 rounded-lg border border-violet-800/50 space-y-1.5">
              <div className="text-[9.5px] text-violet-300 font-bold">
                Regression Estimates (x̂, ŷ)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-emerald-500 shrink-0">val =</span>
                <input
                  type="text"
                  value={estInput}
                  onChange={(e) => setEstInput(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0c1914] border border-violet-800/60 text-violet-100 text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={runEstimateY}
                  className="px-2 py-0.5 rounded bg-violet-600/35 hover:bg-violet-600/50 text-violet-100 border border-violet-400/50 text-[10.5px] font-bold cursor-pointer"
                >
                  ŷ
                </button>
                <button
                  type="button"
                  onClick={runEstimateX}
                  className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/45 text-sky-100 border border-sky-400/50 text-[10.5px] font-bold cursor-pointer"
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
  const [p1, setP1] = useState('-1');
  const [p2, setP2] = useState('1');
  const [p3, setP3] = useState('1');
  const [p4, setP4] = useState('0');
  const [xList, setXList] = useState<string[]>(['10', '11', '12', '13']);

  const meta = DIST_ITEMS.find((d) => d.id === dist)!;
  const useList = meta.supportsList && inputMode === 'LIST';

  const selectDist = (id: DistType) => {
    setDist(id);
    if (id === 'NORM_PD') { setP1('36'); setP2('2'); setP3('35'); }
    else if (id === 'NORM_CD') { setP1('-1'); setP2('1'); setP3('1'); setP4('0'); }
    else if (id === 'INV_NORM') { setP1('0.95'); setP2('1'); setP3('0'); }
    else if (id.startsWith('BINOM')) { setP1('10'); setP2('15'); setP3('0.6'); }
    else if (id.startsWith('POISS')) { setP1('2'); setP2('3.5'); }
  };

  // Evaluate single Variable mode result
  const result = useMemo(() => {
    const a = Number(p1);
    const b = Number(p2);
    const c = Number(p3);
    const d = Number(p4);
    if (dist === 'NORM_PD') {
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || b <= 0) {
        return { error: 'Math ERROR: σ > 0 required' };
      }
      return { value: formatNum(normalPD(a, c, b), 6) };
    }
    if (dist === 'NORM_CD') {
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d) || c <= 0) {
        return { error: 'Math ERROR: σ > 0 required' };
      }
      return { value: formatNum(normalCD(a, b, d, c), 6) };
    }
    if (dist === 'INV_NORM') {
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || b <= 0 || a <= 0 || a >= 1) {
        return { error: 'Math ERROR: 0 < Area < 1, σ > 0' };
      }
      return { value: formatNum(invNormalCD(a, c, b), 6) };
    }
    if (dist === 'BINOM_PD' || dist === 'BINOM_CD') {
      if (!Number.isFinite(b) || !Number.isInteger(b) || b < 0 || !Number.isFinite(c) || c < 0 || c > 1) {
        return { error: 'Math ERROR: N ≥ 0 int, 0 ≤ p ≤ 1' };
      }
      if (!Number.isFinite(a) || !Number.isInteger(a) || a < 0 || a > b) {
        return { error: 'Range ERROR: 0 ≤ x ≤ N integer' };
      }
      const val = dist === 'BINOM_PD' ? binomialPD(a, b, c) : binomialCD(a, b, c);
      return { value: formatNum(val, 6) };
    }
    // POISS_PD / POISS_CD
    if (!Number.isFinite(b) || b <= 0) {
      return { error: 'Math ERROR: λ > 0 required' };
    }
    if (!Number.isFinite(a) || !Number.isInteger(a) || a < 0) {
      return { error: 'Range ERROR: x ≥ 0 integer' };
    }
    const val = dist === 'POISS_PD' ? poissonPD(a, b) : poissonCD(a, b);
    return { value: formatNum(val, 6) };
  }, [dist, p1, p2, p3, p4]);

  // Evaluate List mode P column for Binomial / Poisson (manual pp. 32–33)
  const listResults = useMemo(() => {
    if (!useList) return [];
    const nOrLambda = Number(p2);
    const pVal = Number(p3);
    return xList.map((raw) => {
      if (raw.trim() === '') return '';
      const x = Number(raw);
      if (dist === 'BINOM_PD' || dist === 'BINOM_CD') {
        if (!Number.isFinite(nOrLambda) || !Number.isInteger(nOrLambda) || nOrLambda < 0 || !Number.isFinite(pVal) || pVal < 0 || pVal > 1) {
          return 'ERROR';
        }
        if (!Number.isFinite(x) || !Number.isInteger(x) || x < 0 || x > nOrLambda) {
          return 'ERROR';
        }
        const res = dist === 'BINOM_PD' ? binomialPD(x, nOrLambda, pVal) : binomialCD(x, nOrLambda, pVal);
        return formatNum(res, 4);
      }
      // Poisson
      if (!Number.isFinite(nOrLambda) || nOrLambda <= 0) return 'ERROR';
      if (!Number.isFinite(x) || !Number.isInteger(x) || x < 0) return 'ERROR';
      const res = dist === 'POISS_PD' ? poissonPD(x, nOrLambda) : poissonCD(x, nOrLambda);
      return formatNum(res, 4);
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
                ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60 font-bold'
                : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Variable vs List Mode Switcher (Binomial / Poisson) */}
      {meta.supportsList && (
        <div className="flex items-center justify-between gap-2 bg-[#0b1612] px-2 py-1 rounded border border-emerald-900/50">
          <span className="text-[9.5px] text-emerald-500">Input Method:</span>
          <div className="flex gap-1">
            {(['VARIABLE', 'LIST'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                  inputMode === m
                    ? 'bg-sky-500/25 text-sky-100 border-sky-400/60'
                    : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
                }`}
              >
                {m === 'LIST' ? '1: List' : '2: Variable'}
              </button>
            ))}
          </div>
        </div>
      )}

      {dist === 'INV_NORM' && (
        <div className="text-[9.5px] text-amber-300/85">
          Tail setting: Left tail (matches Casio fx-991EX p. 31)
        </div>
      )}

      {/* Parameters */}
      <div className={`grid gap-1.5 ${fields.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {fields.map((f) => (
          <div key={f.label}>
            <label className="block text-[9.5px] text-emerald-500 mb-0.5">{f.label}</label>
            <input
              type="text"
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="w-full px-2 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
            />
          </div>
        ))}
      </div>

      {/* Variable Result OR List Table with P column */}
      {useList ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[9.5px] text-emerald-500">
            <span>
              List ({xList.length}/{MAX_LIST_ROWS})
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={xList.length >= MAX_LIST_ROWS}
                onClick={() => setXList((p) => [...p, '0'])}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-900/45 text-emerald-200 border border-emerald-700/50 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-2.5 h-2.5" /> Row
              </button>
              <button
                type="button"
                onClick={() => setXList(['0'])}
                className="px-1.5 py-0.5 rounded bg-rose-950/40 text-rose-300 border border-rose-800/50 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-36 overflow-y-auto rounded bg-[#07100c] border border-emerald-800/55 divide-y divide-emerald-950/70">
            <div className="grid grid-cols-[22px_1fr_1fr_22px] gap-1 px-1.5 py-1 text-[10px] text-emerald-500 bg-[#0b1612] sticky top-0">
              <span>#</span>
              <span>x</span>
              <span className="text-right text-sky-400">P</span>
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
                  <span className="text-[9.5px] text-emerald-700">{idx + 1}</span>
                  <input
                    type="text"
                    value={rawX}
                    onChange={(e) =>
                      setXList((p) => p.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-0 px-1.5 py-0.5 rounded bg-[#0c1914] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
                  />
                  <span
                    className={`text-right text-[11px] font-semibold truncate ${
                      isErr ? 'text-rose-400' : 'text-sky-200'
                    }`}
                  >
                    {pStr}
                  </span>
                  <button
                    type="button"
                    onClick={() => setXList((p) => (p.length > 1 ? p.filter((_, i) => i !== idx) : p))}
                    className="text-rose-400/80 hover:text-rose-300 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-2 rounded bg-[#07100c] border border-emerald-800/50 flex justify-between items-center gap-2">
          <span className="text-emerald-500">p =</span>
          {'error' in result ? (
            <span className="text-rose-400 text-[10.5px] font-semibold">{result.error}</span>
          ) : (
            <span className="text-emerald-100 font-bold text-sm">{result.value}</span>
          )}
        </div>
      )}
    </div>
  );
};
