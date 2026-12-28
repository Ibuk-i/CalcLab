import { solveRatio } from '../engine/panelMath';
import { CoefficientFix, StepsDrawer } from '../components/StepsDrawer';
import React, { useMemo, useState } from 'react';
import { formatNum } from '../engine/mathEngine';
import { solveLinearSystem, solvePolynomial } from '../engine/solvers';
import { solvePolyInequalityDetailed } from '../engine/statsDist';
import type { AngleUnit } from '../engine/types';


/* -------------------------------------------------------------------------- */
/*                               Equation Panel                               */
/* -------------------------------------------------------------------------- */

export const EquationPanel: React.FC<{ angleUnit: AngleUnit; scan?: { rows?: number[][]; coefficients?: number[] } }> = ({ angleUnit, scan }) => {
  const [tab, setTab] = useState<'SIMUL' | 'POLY'>(scan?.coefficients ? 'POLY' : 'SIMUL');
  const [unknowns, setUnknowns] = useState(scan?.rows?.length ?? 2);
  const [simulGrid, setSimulGrid] = useState<string[][]>(scan?.rows?.map(row => row.map(String)) ?? [
    ['', '', ''],
    ['', '', ''],
  ]);
  const [polyDeg, setPolyDeg] = useState(scan?.coefficients ? scan.coefficients.length - 1 : 2);
  const [polyCoeffs, setPolyCoeffs] = useState<string[]>(Array.from({ length: 5 }, (_, i) => String(scan?.coefficients?.[i] ?? '')));
  const [simulRes, setSimulRes] = useState<string[] | null>(null);
  const [polyRes, setPolyRes] = useState<{ rect: string; polar: string; isComplex: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changeUnknowns = (n: number) => {
    setUnknowns(n);
    setSimulGrid(
      Array.from({ length: n }, () => Array.from({ length: n + 1 }, () => ''))
    );
    setSimulRes(null);
    setError(null);
  };

  const handleSolveSimul = () => {
    setError(null);
    try {
      const A = simulGrid.map((row) => row.slice(0, unknowns).map((v) => Number(v.replaceAll('−', '-'))));
      const b = simulGrid.map((row) => Number(row[unknowns].replaceAll('−', '-')));
      setSimulRes(null);
      if (![...A.flat(), ...b].every(Number.isFinite)) return setError('Syntax ERROR');
      setSimulRes(solveLinearSystem(A, b));
    } catch {
      setError('No unique solution (singular matrix)');
    }
  };

  const handleSolvePoly = () => {
    setError(null);
    try {
      const coeffs = polyCoeffs.slice(0, polyDeg + 1).map((v) => Number(v.replaceAll('−', '-')));
      setPolyRes(null);
      if (!coeffs.every(Number.isFinite)) return setError('Syntax ERROR');
      if (coeffs[0] === 0) return setError('Math ERROR');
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
            onClick={() => { setTab('SIMUL'); setError(null); }}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              tab === 'SIMUL' ? 'bg-lab-action-hover/25 text-lab-soft border border-lab-ink/50' : 'bg-lab-deep/60 text-lab-ink'
            }`}
          >
            Simul Linear
          </button>
          <button
            type="button"
            onClick={() => { setTab('POLY'); setError(null); }}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              tab === 'POLY' ? 'bg-lab-action-hover/25 text-lab-soft border border-lab-ink/50' : 'bg-lab-deep/60 text-lab-ink'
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
                  unknowns === n ? 'bg-lab-action/40 text-lab-light' : 'bg-lab-deep/60 text-lab-ink'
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
                  polyDeg === d ? 'bg-lab-action/40 text-lab-light' : 'bg-lab-deep/60 text-lab-ink'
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
                    {c === unknowns && <span className="text-lab-ink">=</span>}
                    <input
                      type="text"
                      value={cell}
                      onChange={(e) => {
                        setSimulRes(null);
                        setError(null);
                        setSimulGrid((prev) =>
                          prev.map((rw, ri) => (ri === r ? rw.map((cl, ci) => (ci === c ? e.target.value : cl)) : rw))
                        );
                      }}
                      placeholder="0"
                      className="flex-1 min-w-0 px-1 py-1 text-center rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none placeholder:text-lab-muted"
                    />
                    {c < unknowns && <span className="text-lab-muted text-[10px]">{vars[c]}</span>}
                  </React.Fragment>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={handleSolveSimul}
            className="w-full py-1.5 rounded bg-lab-action/30 hover:bg-lab-action/45 text-lab-light border border-lab-ink/40 font-semibold cursor-pointer"
          >
            Solve System
          </button>
          {simulRes && (
            <div className="grid grid-cols-2 gap-1.5 p-2 rounded bg-lab-deep border border-lab-border/50">
              {simulRes.map((val, i) => (
                <div key={i} className="flex justify-between px-2">
                  <span className="text-lab-ink">{vars[i]} =</span>
                  <span className="text-lab-light font-semibold">{val}</span>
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
                    onChange={(e) => {
                      setPolyRes(null);
                      setError(null);
                      setPolyCoeffs((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)));
                    }}
                    className="w-full px-1 py-1 text-center rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none"
                  />
                  {power > 0 && (
                    <span className="text-[10px] text-lab-ink shrink-0">
                      x{power > 1 ? `^${power}` : ''}
                    </span>
                  )}
                </div>
              );
            })}
            <span className="text-lab-ink">= 0</span>
          </div>
          <button
            type="button"
            onClick={handleSolvePoly}
            className="w-full py-1.5 rounded bg-lab-action/30 hover:bg-lab-action/45 text-lab-light border border-lab-ink/40 font-semibold cursor-pointer"
          >
            Solve Roots
          </button>
          {polyRes && (
            <div className="space-y-1 p-2 rounded bg-lab-deep border border-lab-border/50">
              {polyRes.map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-lab-ink">x{i + 1} =</span>
                  <span className="text-lab-light font-semibold">{r.rect}</span>
                  {r.isComplex && <span className="text-lab-soft">{r.polar}</span>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'SIMUL' && simulRes && (
        <StepsDrawer mode="Simultaneous linear equations" angleUnit={angleUnit}
          expression={'Augmented matrix [A | b] = ' + JSON.stringify(simulGrid.map(row => row.map(v => v || '0')))}
          result={simulRes.map((v,i)=>vars[i]+' = '+v).join(', ')} />
      )}
      {tab === 'POLY' && polyRes && (
        <StepsDrawer mode="Polynomial equation" angleUnit={angleUnit}
          expression={polyCoeffs.slice(0,polyDeg+1).map((v,i)=>'('+(v || '0')+')x^'+(polyDeg-i)).join(' + ')+' = 0'}
          result={polyRes.map(r=>r.rect).join(', ')} />
      )}
      <div className="text-lab-alpha text-[11px] empty:hidden">{error}
        <CoefficientFix mode={tab==='SIMUL' ? 'Augmented matrix in row order, '+unknowns+' unknowns' : 'Polynomial coefficients in descending order'}
          values={tab==='SIMUL'?simulGrid.flat():polyCoeffs.slice(0,polyDeg+1)} error={error}
          onChange={values=>{
            if(tab==='SIMUL') {
              const rows=simulGrid.map((_,i)=>values.slice(i*(unknowns+1),(i+1)*(unknowns+1)));
              solveLinearSystem(rows.map(row=>row.slice(0,-1).map(Number)),rows.map(row=>Number(row[unknowns])));
              setSimulGrid(rows);
            } else {
              if(Number(values[0])===0) throw new Error('The leading coefficient must be nonzero.');
              setPolyCoeffs([...values,...polyCoeffs.slice(values.length)]);
            }
            setError(null);
          }}/>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                           13: Inequality Panel                             */
/* -------------------------------------------------------------------------- */

export const InequalityPanel: React.FC = () => {
  const [deg, setDeg] = useState(2);
  const [op, setOp] = useState<'>' | '>=' | '<' | '<='>('>');
  const [coeffs, setCoeffs] = useState(['', '', '', '', '']);

  const solution = useMemo(() => {
    const active = coeffs.slice(0, deg + 1);
    if (active.every((v) => !v.trim())) return null;
    const c = active.map((v) => Number(v.replaceAll('−', '-')));
    if (!c.every(Number.isFinite)) return { roots: [], kind: 'ERROR', algebraic: 'Syntax ERROR', interval: '—' };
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
                  ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
                  : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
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
                  ? 'bg-lab-imag/25 text-lab-light border-lab-imag/60 font-bold'
                  : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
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
                placeholder="0"
                className="w-full px-1 py-1 text-center rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none placeholder:text-lab-muted focus:border-lab-ink"
              />
              {power > 0 && (
                <span className="text-[10px] text-lab-ink shrink-0">
                  x{power > 1 ? `^${power}` : ''}
                </span>
              )}
            </div>
          );
        })}
        <span className="text-lab-soft font-bold shrink-0">{opLabel} 0</span>
      </div>

      <div className="p-2 rounded bg-lab-deep border border-lab-border/55 space-y-1">
        <div className="flex items-center justify-between text-[9.5px] text-lab-ink">
          <span>Solution</span>
          {solution && solution.roots.length > 0 && (
            <span>Roots: {solution.roots.map((r) => formatNum(r, 4)).join(', ')}</span>
          )}
        </div>
        {solution ? (
          <>
            <div
              className={`font-bold text-sm ${
                solution.kind === 'NO_SOLUTION' || solution.kind === 'ALL_REAL'
                  ? 'text-lab-soft'
                  : 'text-lab-light'
              }`}
            >
              {solution.algebraic}
            </div>
            <div className="text-[10.5px] text-lab-ink border-t border-lab-deep/40 pt-1">
              Interval: {solution.interval}
            </div>
          </>
        ) : (
          <div className="text-lab-muted text-[10.5px]">Enter coefficients to solve</div>
        )}
        <CoefficientFix mode={'Polynomial inequality '+op+' 0, descending coefficients'}
          error={solution?.kind==='ERROR'?solution.algebraic:null} values={coeffs.slice(0,deg+1)}
          onChange={values=>setCoeffs([...values,...coeffs.slice(values.length)])}/>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                              14: Ratio Panel                               */
/* -------------------------------------------------------------------------- */

export const RatioPanel: React.FC = () => {
  const [form, setForm] = useState<'X_LEFT' | 'X_RIGHT'>('X_LEFT');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [other, setOther] = useState('');

  const res = useMemo(() => {
    return solveRatio(form, a, b, other);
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
              ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
              : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
          }`}
        >
          1: A:B = X:D
        </button>
        <button
          type="button"
          onClick={() => setForm('X_RIGHT')}
          className={`flex-1 py-1 rounded text-[11px] cursor-pointer border ${
            form === 'X_RIGHT'
              ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
              : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
          }`}
        >
          2: A:B = C:X
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-lab-ink">A</label>
          <input
            type="text"
            value={a}
            onChange={(e) => setA(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
          />
        </div>
        <div>
          <label className="block text-[10px] text-lab-ink">B</label>
          <input
            type="text"
            value={b}
            onChange={(e) => setB(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
          />
        </div>
        <div>
          <label className="block text-[10px] text-lab-ink">{form === 'X_LEFT' ? 'D' : 'C'}</label>
          <input
            type="text"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 p-2 rounded bg-lab-deep border border-lab-border/50">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-lab-ink">X =</span>
          {res === null ? (
            <span className="text-lab-muted text-[11px]">—</span>
          ) : 'error' in res ? (
            <span className="text-lab-alpha font-semibold text-[11px]">{res.error}</span>
          ) : (
            <span className="text-lab-light font-bold text-base">{res.value}</span>
          )}
          <CoefficientFix mode={'Ratio '+form} values={[a,b,other]} error={res?.error}
            onChange={values=>{
              if(values.some(v=>Number(v)===0)) throw new Error('Ratio coefficients must be nonzero.');
              setA(values[0]); setB(values[1]); setOther(values[2]);
            }}/>
        </div>
        <button
          type="button"
          onClick={resetToOne}
          title="Reset all coefficients to 1 (fx-991EX AC)"
          className="px-2 py-0.5 rounded bg-lab-deep/70 hover:bg-lab-bar/60 text-lab-ink border border-lab-border/60 text-[10px] cursor-pointer shrink-0"
        >
          Reset→1
        </button>
      </div>
    </div>
  );
};
