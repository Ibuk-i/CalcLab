import React, { useMemo, useState } from 'react';
import { formatNum } from '../engine/mathEngine';
import { solveLinearSystem, solvePolynomial } from '../engine/solvers';
import { solvePolyInequalityDetailed } from '../engine/statsDist';
import type { AngleUnit } from '../engine/types';


/* -------------------------------------------------------------------------- */
/*                               Equation Panel                               */
/* -------------------------------------------------------------------------- */

export const EquationPanel: React.FC<{ angleUnit: AngleUnit }> = ({ angleUnit }) => {
  const [tab, setTab] = useState<'SIMUL' | 'POLY'>('SIMUL');
  const [unknowns, setUnknowns] = useState(2);
  const [simulGrid, setSimulGrid] = useState<string[][]>([
    ['2', '1', '5'],
    ['1', '-1', '1'],
  ]);
  const [polyDeg, setPolyDeg] = useState(2);
  const [polyCoeffs, setPolyCoeffs] = useState<string[]>(['1', '2', '5', '0', '0']);
  const [simulRes, setSimulRes] = useState<string[] | null>(null);
  const [polyRes, setPolyRes] = useState<{ rect: string; polar: string; isComplex: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changeUnknowns = (n: number) => {
    setUnknowns(n);
    setSimulGrid(
      Array.from({ length: n }, (_, r) =>
        Array.from({ length: n + 1 }, (_, c) => (c === n ? '1' : r === c ? '1' : '0'))
      )
    );
    setSimulRes(null);
    setError(null);
  };

  const handleSolveSimul = () => {
    setError(null);
    try {
      const A = simulGrid.map((row) => row.slice(0, unknowns).map((v) => Number(v) || 0));
      const b = simulGrid.map((row) => Number(row[unknowns]) || 0);
      setSimulRes(solveLinearSystem(A, b));
    } catch {
      setError('No unique solution (singular matrix)');
    }
  };

  const handleSolvePoly = () => {
    setError(null);
    try {
      const coeffs = polyCoeffs.slice(0, polyDeg + 1).map((v) => Number(v) || 0);
      setPolyRes(solvePolynomial(coeffs, angleUnit));
    } catch {
      setError('Polynomial solve error');
    }
  };

  const vars = ['x', 'y', 'z', 't'];

  return (
    <div className="space-y-2 text-xs font-mono">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('SIMUL')}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              tab === 'SIMUL' ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50' : 'bg-emerald-950/60 text-emerald-500'
            }`}
          >
            Simul Linear
          </button>
          <button
            type="button"
            onClick={() => setTab('POLY')}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              tab === 'POLY' ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50' : 'bg-emerald-950/60 text-emerald-500'
            }`}
          >
            Polynomial
          </button>
        </div>

        {tab === 'SIMUL' ? (
          <div className="flex gap-1">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => changeUnknowns(n)}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                  unknowns === n ? 'bg-emerald-600/40 text-emerald-100' : 'bg-emerald-950/60 text-emerald-500'
                }`}
              >
                {n}×{n}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex gap-1">
            {[2, 3, 4].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setPolyDeg(d);
                  setPolyRes(null);
                }}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                  polyDeg === d ? 'bg-emerald-600/40 text-emerald-100' : 'bg-emerald-950/60 text-emerald-500'
                }`}
              >
                deg {d}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'SIMUL' ? (
        <>
          <div className="space-y-1">
            {simulGrid.map((row, r) => (
              <div key={r} className="flex items-center gap-1">
                {row.map((cell, c) => (
                  <React.Fragment key={c}>
                    {c === unknowns && <span className="text-emerald-500">=</span>}
                    <input
                      type="text"
                      value={cell}
                      onChange={(e) =>
                        setSimulGrid((prev) =>
                          prev.map((rw, ri) => (ri === r ? rw.map((cl, ci) => (ci === c ? e.target.value : cl)) : rw))
                        )
                      }
                      className="flex-1 min-w-0 px-1 py-1 text-center rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none"
                    />
                    {c < unknowns && <span className="text-emerald-600 text-[10px]">{vars[c]}</span>}
                  </React.Fragment>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={handleSolveSimul}
            className="w-full py-1.5 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-100 border border-emerald-500/40 font-semibold cursor-pointer"
          >
            Solve System
          </button>
          {simulRes && (
            <div className="grid grid-cols-2 gap-1.5 p-2 rounded bg-[#07100c] border border-emerald-800/50">
              {simulRes.map((val, i) => (
                <div key={i} className="flex justify-between px-2">
                  <span className="text-emerald-500">{vars[i]} =</span>
                  <span className="text-emerald-100 font-semibold">{val}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-1 flex-wrap">
            {Array.from({ length: polyDeg + 1 }).map((_, idx) => {
              const power = polyDeg - idx;
              return (
                <div key={idx} className="flex items-center gap-0.5 flex-1 min-w-[52px]">
                  <input
                    type="text"
                    value={polyCoeffs[idx] ?? '0'}
                    onChange={(e) =>
                      setPolyCoeffs((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="w-full px-1 py-1 text-center rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none"
                  />
                  {power > 0 && (
                    <span className="text-[10px] text-emerald-500 shrink-0">
                      x{power > 1 ? `^${power}` : ''}
                    </span>
                  )}
                </div>
              );
            })}
            <span className="text-emerald-500">= 0</span>
          </div>
          <button
            type="button"
            onClick={handleSolvePoly}
            className="w-full py-1.5 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-100 border border-emerald-500/40 font-semibold cursor-pointer"
          >
            Solve Roots
          </button>
          {polyRes && (
            <div className="space-y-1 p-2 rounded bg-[#07100c] border border-emerald-800/50">
              {polyRes.map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-emerald-500">x{i + 1} =</span>
                  <span className="text-emerald-100 font-semibold">{r.rect}</span>
                  {r.isComplex && <span className="text-violet-300">{r.polar}</span>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {error && <div className="text-rose-400 text-[11px]">{error}</div>}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                           13: Inequality Panel                             */
/* -------------------------------------------------------------------------- */

export const InequalityPanel: React.FC = () => {
  const [deg, setDeg] = useState(2);
  const [op, setOp] = useState<'>' | '>=' | '<' | '<='>('>');
  const [coeffs, setCoeffs] = useState(['1', '-1', '-6', '0', '0']);

  const solution = useMemo(() => {
    const c = coeffs.slice(0, deg + 1).map((v) => Number(v) || 0);
    return solvePolyInequalityDetailed(c, op);
  }, [coeffs, deg, op]);

  const opLabel = op === '>=' ? '≥' : op === '<=' ? '≤' : op;

  return (
    <div className="space-y-2 text-xs font-mono">
      <div className="flex items-center justify-between gap-1 flex-wrap">
        <div className="flex gap-1">
          {[2, 3, 4].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDeg(d)}
              className={`px-2 py-0.5 rounded text-[10px] cursor-pointer border ${
                deg === d
                  ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60 font-bold'
                  : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
              }`}
            >
              deg {d}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {(['>', '<', '>=', '<='] as const).map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setOp(sym)}
              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer border ${
                op === sym
                  ? 'bg-violet-500/25 text-violet-100 border-violet-400/60 font-bold'
                  : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
              }`}
            >
              {sym === '>=' ? '≥' : sym === '<=' ? '≤' : sym} 0
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        {Array.from({ length: deg + 1 }).map((_, idx) => {
          const power = deg - idx;
          return (
            <div key={idx} className="flex items-center gap-0.5 flex-1 min-w-[46px]">
              <input
                type="text"
                value={coeffs[idx]}
                onChange={(e) => setCoeffs((p) => p.map((v, i) => (i === idx ? e.target.value : v)))}
                onFocus={(e) => e.target.select()}
                className="w-full px-1 py-1 text-center rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
              />
              {power > 0 && (
                <span className="text-[10px] text-emerald-500 shrink-0">
                  x{power > 1 ? `^${power}` : ''}
                </span>
              )}
            </div>
          );
        })}
        <span className="text-violet-300 font-bold shrink-0">{opLabel} 0</span>
      </div>

      <div className="p-2 rounded bg-[#07100c] border border-emerald-800/55 space-y-1">
        <div className="flex items-center justify-between text-[9.5px] text-emerald-500">
          <span>Solution</span>
          {solution.roots.length > 0 && (
            <span>Roots: {solution.roots.map((r) => formatNum(r, 4)).join(', ')}</span>
          )}
        </div>
        <div
          className={`font-bold text-sm ${
            solution.kind === 'NO_SOLUTION'
              ? 'text-rose-300'
              : solution.kind === 'ALL_REAL'
                ? 'text-sky-200'
                : 'text-emerald-100'
          }`}
        >
          {solution.algebraic}
        </div>
        <div className="text-[10.5px] text-emerald-400/90 border-t border-emerald-900/40 pt-1">
          Interval: {solution.interval}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                              14: Ratio Panel                               */
/* -------------------------------------------------------------------------- */

export const RatioPanel: React.FC = () => {
  const [form, setForm] = useState<'X_LEFT' | 'X_RIGHT'>('X_LEFT');
  const [a, setA] = useState('3');
  const [b, setB] = useState('8');
  const [other, setOther] = useState('12');

  const res = useMemo(() => {
    const A = Number(a);
    const B = Number(b);
    const O = Number(other);
    if (!a.trim() || !b.trim() || !other.trim() || !Number.isFinite(A) || !Number.isFinite(B) || !Number.isFinite(O)) {
      return { error: 'Syntax ERROR' };
    }
    // Casio fx-991EX p. 30: Math ERROR occurs if ANY coefficient is 0
    if (A === 0 || B === 0 || O === 0) {
      return { error: 'Math ERROR (coefficient cannot be 0)' };
    }
    if (form === 'X_LEFT') {
      // A : B = X : D => X = (A * D) / B
      return { value: formatNum((A * O) / B, 9) };
    }
    // A : B = C : X => X = (B * C) / A
    return { value: formatNum((B * O) / A, 9) };
  }, [form, a, b, other]);

  const resetToOne = () => {
    setA('1');
    setB('1');
    setOther('1');
  };

  return (
    <div className="space-y-2 text-xs font-mono">
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => setForm('X_LEFT')}
          className={`flex-1 py-1 rounded text-[11px] cursor-pointer border ${
            form === 'X_LEFT'
              ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60 font-bold'
              : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
          }`}
        >
          1: A:B = X:D
        </button>
        <button
          type="button"
          onClick={() => setForm('X_RIGHT')}
          className={`flex-1 py-1 rounded text-[11px] cursor-pointer border ${
            form === 'X_RIGHT'
              ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60 font-bold'
              : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50'
          }`}
        >
          2: A:B = C:X
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-emerald-500">A</label>
          <input
            type="text"
            value={a}
            onChange={(e) => setA(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
          />
        </div>
        <div>
          <label className="block text-[10px] text-emerald-500">B</label>
          <input
            type="text"
            value={b}
            onChange={(e) => setB(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
          />
        </div>
        <div>
          <label className="block text-[10px] text-emerald-500">{form === 'X_LEFT' ? 'D' : 'C'}</label>
          <input
            type="text"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 p-2 rounded bg-[#07100c] border border-emerald-800/50">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-emerald-500">X =</span>
          {'error' in res ? (
            <span className="text-rose-400 font-semibold text-[11px]">{res.error}</span>
          ) : (
            <span className="text-emerald-100 font-bold text-base">{res.value}</span>
          )}
        </div>
        <button
          type="button"
          onClick={resetToOne}
          title="Reset all coefficients to 1 (fx-991EX AC)"
          className="px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900/60 text-emerald-400 border border-emerald-800/60 text-[10px] cursor-pointer shrink-0"
        >
          Reset→1
        </button>
      </div>
    </div>
  );
};
