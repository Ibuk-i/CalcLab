import React, { useMemo, useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { evaluateExpression, formatNum } from '../engine/mathEngine';
import type { AngleUnit, CustomFormula, VariableScope } from '../engine/types';

/* -------------------------------------------------------------------------- */
/*                              12: Table Panel                               */
/* -------------------------------------------------------------------------- */

interface TablePanelProps {
  fxExpr: string;
  gxExpr: string;
  onChangeFx: (v: string) => void;
  onChangeGx: (v: string) => void;
  angleUnit: AngleUnit;
  scope?: VariableScope;
  formulas?: CustomFormula[];
}

function buildRangeXList(startStr: string, endStr: string, stepStr: string, maxRows: number): { list: string[]; error?: string } {
  const s = Number(startStr);
  const e = Number(endStr);
  const st = Number(stepStr);
  if (!Number.isFinite(s) || !Number.isFinite(e) || !Number.isFinite(st) || st === 0) {
    return { list: [], error: 'Syntax ERROR: check Start, End, Step' };
  }
  const absStep = Math.abs(st);
  const dir = e >= s ? 1 : -1;
  const count = Math.floor(Math.abs(e - s) / absStep + 1e-9) + 1;
  if (count > maxRows) {
    return { list: [], error: `Range ERROR: exceeds max ${maxRows} rows` };
  }
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = s + dir * i * absStep;
    const cleanX = Math.abs(x) < 1e-12 ? 0 : x;
    out.push(formatNum(cleanX, 9));
  }
  return { list: out };
}

export const TablePanel: React.FC<TablePanelProps> = ({
  fxExpr,
  gxExpr,
  onChangeFx,
  onChangeGx,
  angleUnit,
  scope = {},
  formulas = [],
}) => {
  const [useG, setUseG] = useState<boolean>(true);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [step, setStep] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  // Editable x column (fx-991EX p. 28: changing an x cell live-updates its row)
  const [xCells, setXCells] = useState<string[]>([]);

  const maxRows = useG ? 30 : 45; // Exact Casio fx-991EX p. 28 limits

  const generateTable = (nextUseG = useG) => {
    if (!start.trim() && !end.trim() && !step.trim()) {
      setRangeError(null);
      setXCells([]);
      return;
    }
    const limit = nextUseG ? 30 : 45;
    const res = buildRangeXList(start, end, step, limit);
    if (res.error) {
      setRangeError(res.error);
      return;
    }
    setRangeError(null);
    setXCells(res.list);
  };

  const rows = useMemo(() => {
    return xCells.map((rawX) => {
      const trimmed = rawX.trim();
      if (!trimmed) return { rawX, fx: '—', gx: '—' };
      const xEval = evaluateExpression(trimmed, angleUnit, 'CALCULATE', scope, formulas);
      if (xEval.isError || typeof xEval.rawValue !== 'number') {
        return { rawX, fx: 'ERR', gx: 'ERR' };
      }
      const xVal = xEval.rawValue;
      const rf = fxExpr.trim()
        ? evaluateExpression(fxExpr, angleUnit, 'CALCULATE', { ...scope, x: xVal }, formulas)
        : null;
      const rg =
        useG && gxExpr.trim()
          ? evaluateExpression(gxExpr, angleUnit, 'CALCULATE', { ...scope, x: xVal }, formulas)
          : null;
      return {
        rawX,
        fx: rf ? (rf.isError ? 'ERR' : rf.primaryText) : '—',
        gx: rg ? (rg.isError ? 'ERR' : rg.primaryText) : '—',
      };
    });
  }, [xCells, fxExpr, gxExpr, useG, angleUnit, scope, formulas]);

  const handleXKeyDown = (e: React.KeyboardEvent, idx: number) => {
    // fx-991EX p. 28 tip: pressing '+' or '-' in an x cell fills prev_x ± step
    const stepNum = Math.abs(Number(step) || 1);
    if (idx > 0 && (e.key === '+' || e.key === '=')) {
      const prev = Number(xCells[idx - 1]);
      if (Number.isFinite(prev)) {
        e.preventDefault();
        const nextVal = formatNum(prev + stepNum, 9);
        setXCells((p) => p.map((v, i) => (i === idx ? nextVal : v)));
      }
    } else if (idx > 0 && e.key === '-' && xCells[idx] === '') {
      const prev = Number(xCells[idx - 1]);
      if (Number.isFinite(prev)) {
        e.preventDefault();
        const nextVal = formatNum(prev - stepNum, 9);
        setXCells((p) => p.map((v, i) => (i === idx ? nextVal : v)));
      }
    }
  };

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* Function mode toggle: f(x) vs f(x), g(x) */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-lab-ink">
          Max {maxRows} rows · edit any x cell live
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => {
              setUseG(false);
              setRangeError(null);
            }}
            className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer ${
              !useG
                ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
            }`}
          >
            f(x)
          </button>
          <button
            type="button"
            onClick={() => {
              setUseG(true);
              setRangeError(null);
            }}
            className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer ${
              useG
                ? 'bg-lab-base/25 text-lab-light border-lab-base/60 font-bold'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50'
            }`}
          >
            f(x), g(x)
          </button>
        </div>
      </div>

      {/* f(x) and optional g(x) inputs */}
      <div className={`grid gap-1.5 ${useG ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <div>
          <label className="block text-[10px] text-lab-ink">f(x) =</label>
          <input
            type="text"
            value={fxExpr}
            onChange={(e) => onChangeFx(e.target.value)}
            placeholder="e.g. x^2 + 1/2"
            className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
          />
        </div>
        {useG && (
          <div>
            <label className="block text-[10px] text-lab-base">g(x) = (optional)</label>
            <input
              type="text"
              value={gxExpr}
              onChange={(e) => onChangeGx(e.target.value)}
              placeholder="e.g. x^2 - 1/2"
              className="w-full px-2 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none focus:border-lab-base"
            />
          </div>
        )}
      </div>

      {/* Table Range: Start, End, Step + Generate */}
      <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-end">
        <div>
          <label className="block text-[10px] text-lab-ink">Start</label>
          <input
            type="text"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generateTable()}
            placeholder="-1"
            className="w-full px-1.5 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none placeholder:text-lab-muted focus:border-lab-ink"
          />
        </div>
        <div>
          <label className="block text-[10px] text-lab-ink">End</label>
          <input
            type="text"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generateTable()}
            placeholder="1"
            className="w-full px-1.5 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none placeholder:text-lab-muted focus:border-lab-ink"
          />
        </div>
        <div>
          <label className="block text-[10px] text-lab-ink">Step</label>
          <input
            type="text"
            value={step}
            onChange={(e) => setStep(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && generateTable()}
            placeholder="0.5"
            className="w-full px-1.5 py-1 rounded bg-lab-deep border border-lab-border/60 text-lab-light outline-none placeholder:text-lab-muted focus:border-lab-ink"
          />
        </div>
        <button
          type="button"
          onClick={() => generateTable()}
          className="px-2.5 py-1 rounded bg-lab-action/80 hover:bg-lab-action-hover text-lab-light font-bold text-[10.5px] cursor-pointer flex items-center gap-1 h-[26px]"
        >
          <Play className="w-2.5 h-2.5" /> Gen
        </button>
      </div>

      {rangeError && <div className="text-lab-alpha text-[10px]">{rangeError}</div>}

      {/* Editable Table */}
      <div className="max-h-36 overflow-y-auto rounded border border-lab-deep/60 bg-lab-deep">
        <table className="w-full text-[11px] border-collapse">
          <thead className="sticky top-0 bg-lab-bar text-lab-ink z-10">
            <tr>
              <th className="py-1 px-1.5 text-left w-6 text-lab-muted">#</th>
              <th className="py-1 px-1.5 text-left">x</th>
              <th className="py-1 px-1.5 text-right">f(x)</th>
              {useG && <th className="py-1 px-1.5 text-right text-lab-base">g(x)</th>}
              <th className="w-6" />
            </tr>
          </thead>
          <tbody className="divide-y divide-lab-deep/60">
            {xCells.length === 0 && (
              <tr>
                <td colSpan={useG ? 5 : 4} className="py-3 px-2 text-center text-[10px] text-lab-muted">
                  Set Start, End, Step and press Gen, or add an x row
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="py-0.5 px-1.5 text-[9.5px] text-lab-muted">{i + 1}</td>
                <td className="py-0.5 px-1">
                  <input
                    type="text"
                    value={r.rawX}
                    onChange={(e) =>
                      setXCells((p) => p.map((v, idx) => (idx === i ? e.target.value : v)))
                    }
                    onKeyDown={(e) => handleXKeyDown(e, i)}
                    onFocus={(e) => e.target.select()}
                    className="w-full min-w-[48px] px-1 py-0.5 rounded bg-lab-bar border border-lab-border/50 text-lab-soft text-[10.5px] outline-none focus:border-lab-ink"
                  />
                </td>
                <td
                  className={`py-0.5 px-1.5 text-right ${
                    r.fx === 'ERR' ? 'text-lab-alpha' : 'text-lab-light'
                  }`}
                >
                  {r.fx}
                </td>
                {useG && (
                  <td
                    className={`py-0.5 px-1.5 text-right ${
                      r.gx === 'ERR' ? 'text-lab-alpha' : 'text-lab-soft'
                    }`}
                  >
                    {r.gx}
                  </td>
                )}
                <td className="px-1 text-center">
                  <button
                    type="button"
                    onClick={() => setXCells((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : p))}
                    className="text-lab-alpha hover:text-lab-soft cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        disabled={xCells.length >= maxRows}
        onClick={() => {
          const last = Number(xCells[xCells.length - 1]);
          const st = Math.abs(Number(step) || 1);
          const nextX = Number.isFinite(last) ? formatNum(last + st, 9) : '0';
          setXCells((p) => [...p, nextX]);
        }}
        className="w-full py-0.5 rounded bg-lab-deep/60 hover:bg-lab-bar/50 text-lab-ink text-[10px] cursor-pointer flex items-center justify-center gap-1 disabled:opacity-40"
      >
        <Plus className="w-3 h-3" /> Add x row ({xCells.length}/{maxRows})
      </button>
    </div>
  );
};
