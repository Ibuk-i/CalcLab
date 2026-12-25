import React, { useMemo, useState } from 'react';
import { RefreshCw, Trash2, X } from 'lucide-react';
import { formatNum } from '../engine/mathEngine';
import {
  evalSpreadsheetConstant,
  evaluateSpreadsheet,
  fillSpreadsheetFormula,
  fillSpreadsheetValue,
  SHEET_MAX_COLS,
  SHEET_MAX_ROWS,
} from '../engine/statsDist';

/* -------------------------------------------------------------------------- */
/*                          11: Spreadsheet (5 x 45)                          */
/* -------------------------------------------------------------------------- */

const SHEET_COLS = ['A', 'B', 'C', 'D', 'E'];

type FillDialogMode = 'FORMULA' | 'VALUE' | null;

function createInitialGrid(): string[][] {
  // Preloaded with Casio fx-991EX User's Guide pp. 33–36 example (A1:A3=35,42,49; B=2A-3; A4=Sum(A1:A3))
  const g = Array.from({ length: SHEET_MAX_ROWS }, () =>
    Array.from({ length: SHEET_MAX_COLS }, () => '')
  );
  g[0][0] = '35';
  g[1][0] = '42';
  g[2][0] = '49';
  g[0][1] = '=2A1-3';
  g[1][1] = '=2A2-3';
  g[2][1] = '=2A3-3';
  g[3][0] = '=Sum(A1:A3)';
  return g;
}

export const SpreadsheetPanel: React.FC = () => {
  const [grid, setGrid] = useState<string[][]>(() => createInitialGrid());
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [visibleRows, setVisibleRows] = useState(12);
  const [showFormula, setShowFormula] = useState(true);
  const [autoCalc, setAutoCalc] = useState(true);
  const [manualSnapshot, setManualSnapshot] = useState<(number | string)[][] | null>(null);

  // Fill Formula / Fill Value dialogs (fx-991EX p. 36)
  const [fillMode, setFillMode] = useState<FillDialogMode>(null);
  const [fillExpr, setFillExpr] = useState('=2A1-3');
  const [fillRange, setFillRange] = useState('B1:B3');
  const [fillError, setFillError] = useState<string | null>(null);

  const liveEvaluated = useMemo(() => evaluateSpreadsheet(grid), [grid]);
  const evaluated = autoCalc || !manualSnapshot ? liveEvaluated : manualSnapshot;

  const cellName = `${SHEET_COLS[selected.c]}${selected.r + 1}`;
  const rawVal = grid[selected.r][selected.c];
  const displayVal = evaluated[selected.r][selected.c];
  const editBoxValue = showFormula
    ? rawVal
    : typeof displayVal === 'number'
      ? formatNum(displayVal, 8)
      : String(displayVal);

  const updateCellRaw = (r: number, c: number, val: string) => {
    setGrid((prev) =>
      prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row))
    );
  };

  // Commit constant expressions (e.g. `7*5` or `A2+7` without leading `=`) on Enter/Blur
  const commitSelectedCell = () => {
    const trimmed = rawVal.trim();
    if (!trimmed || trimmed.startsWith('=')) return;
    const isPlainNum = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(trimmed);
    if (isPlainNum) return;
    const res = evalSpreadsheetConstant(trimmed, grid);
    updateCellRaw(selected.r, selected.c, typeof res === 'number' ? formatNum(res, 10) : String(res));
  };

  const openFillDialog = (mode: 'FORMULA' | 'VALUE') => {
    setFillError(null);
    setFillMode(mode);
    const col = SHEET_COLS[selected.c];
    const startRow = selected.r + 1;
    const endRow = Math.min(SHEET_MAX_ROWS, startRow + 2);
    setFillRange(`${col}${startRow}:${col}${endRow}`);
    if (mode === 'FORMULA') {
      const leftCol = SHEET_COLS[Math.max(0, selected.c - 1)];
      setFillExpr(`=2${leftCol}${startRow}-3`);
    } else {
      const leftCol = SHEET_COLS[Math.max(0, selected.c - 1)];
      setFillExpr(`${leftCol}${startRow}×3`);
    }
  };

  const applyFillDialog = () => {
    setFillError(null);
    const res =
      fillMode === 'FORMULA'
        ? fillSpreadsheetFormula(grid, fillExpr, fillRange)
        : fillSpreadsheetValue(grid, fillExpr, fillRange);
    if ('error' in res) {
      setFillError(res.error);
      return;
    }
    setGrid(res.grid);
    if (!autoCalc) {
      setManualSnapshot(evaluateSpreadsheet(res.grid));
    }
    setFillMode(null);
  };

  const toggleAutoCalc = () => {
    if (autoCalc) {
      setManualSnapshot(liveEvaluated);
      setAutoCalc(false);
    } else {
      setAutoCalc(true);
      setManualSnapshot(null);
    }
  };

  const handleRecalculate = () => {
    setManualSnapshot(evaluateSpreadsheet(grid));
  };

  const handleDeleteAll = () => {
    const empty = Array.from({ length: SHEET_MAX_ROWS }, () =>
      Array.from({ length: SHEET_MAX_COLS }, () => '')
    );
    setGrid(empty);
    setManualSnapshot(evaluateSpreadsheet(empty));
  };

  const insertHelper = (tok: string) => {
    if (!showFormula) setShowFormula(true);
    updateCellRaw(selected.r, selected.c, rawVal + tok);
  };

  return (
    <div className="space-y-1.5 text-xs font-mono">
      {/* Formula / Value Edit Box + Controls */}
      <div className="flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/60 font-bold shrink-0">
          {cellName}
        </span>
        <input
          type="text"
          value={editBoxValue}
          onChange={(e) => {
            if (!showFormula) setShowFormula(true);
            updateCellRaw(selected.r, selected.c, e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitSelectedCell();
              setSelected((s) => ({ r: Math.min(SHEET_MAX_ROWS - 1, s.r + 1), c: s.c }));
            }
          }}
          onBlur={commitSelectedCell}
          placeholder="Const or =Sum(A1:A3), =$A$1*B1"
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={() => updateCellRaw(selected.r, selected.c, '')}
          title="Delete cell"
          className="p-1 rounded bg-emerald-950/70 hover:bg-rose-950/60 text-rose-400 border border-emerald-900/60 cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Action Strip: Fill Formula, Fill Value, $, Functions, Auto Calc, Show Cell */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => openFillDialog('FORMULA')}
          className="px-1.5 py-0.5 rounded bg-emerald-900/45 hover:bg-emerald-800/60 text-emerald-200 border border-emerald-700/50 text-[9.5px] font-bold cursor-pointer"
        >
          Fill Formula
        </button>
        <button
          type="button"
          onClick={() => openFillDialog('VALUE')}
          className="px-1.5 py-0.5 rounded bg-sky-900/40 hover:bg-sky-800/55 text-sky-200 border border-sky-700/50 text-[9.5px] font-bold cursor-pointer"
        >
          Fill Value
        </button>
        {['$', 'Sum(', 'Mean(', 'Min(', 'Max('].map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() => insertHelper(tok)}
            className="px-1.5 py-0.5 rounded bg-[#0d1914] hover:bg-emerald-900/45 text-teal-200 border border-emerald-800/55 text-[9.5px] cursor-pointer"
          >
            {tok}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowFormula((v) => !v)}
          className="px-1.5 py-0.5 rounded bg-[#0d1914] text-amber-300 border border-amber-800/50 text-[9.5px] cursor-pointer"
          title="Toggle Show Cell (Formula / Value)"
        >
          {showFormula ? 'Show: Form' : 'Show: Val'}
        </button>
        <button
          type="button"
          onClick={toggleAutoCalc}
          className={`px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer ${
            autoCalc
              ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/50'
              : 'bg-amber-950/40 text-amber-200 border-amber-600/50'
          }`}
        >
          Auto:{autoCalc ? 'ON' : 'OFF'}
        </button>
        {!autoCalc && (
          <button
            type="button"
            onClick={handleRecalculate}
            title="Recalculate"
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-100 border border-amber-400/50 text-[9.5px] cursor-pointer"
          >
            <RefreshCw className="w-2.5 h-2.5" /> Calc
          </button>
        )}
        <button
          type="button"
          onClick={handleDeleteAll}
          className="ml-auto px-1.5 py-0.5 rounded bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-800/50 text-[9.5px] cursor-pointer"
        >
          Del All
        </button>
      </div>

      {/* Fill Formula / Fill Value Dialog */}
      {fillMode && (
        <div className="p-2 rounded-lg bg-[#0b1612] border border-emerald-600/60 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold text-emerald-300">
              {fillMode === 'FORMULA' ? 'Fill Formula' : 'Fill Value'}
            </span>
            <button
              type="button"
              onClick={() => setFillMode(null)}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-[54px_1fr] gap-1.5 items-center text-[10.5px]">
            <span className="text-emerald-500">{fillMode === 'FORMULA' ? 'Form:' : 'Value:'}</span>
            <input
              type="text"
              value={fillExpr}
              onChange={(e) => setFillExpr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyFillDialog();
                }
              }}
              placeholder={fillMode === 'FORMULA' ? '=2A1-3 or $A$1*B1' : 'B1×3'}
              className="px-1.5 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
            />
            <span className="text-emerald-500">Range:</span>
            <input
              type="text"
              value={fillRange}
              onChange={(e) => setFillRange(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyFillDialog();
                }
              }}
              placeholder="B1:B3"
              className="px-1.5 py-1 rounded bg-[#07100c] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
            />
          </div>
          {fillError && <div className="text-rose-400 text-[10px]">{fillError}</div>}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setFillMode(null)}
              className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-400 border border-emerald-900/60 text-[10px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={applyFillDialog}
              className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {/* A1:E45 Spreadsheet Grid */}
      <div className="max-h-40 overflow-auto rounded border border-emerald-900/60 bg-[#07100c]">
        <table className="w-full border-collapse text-[10px]">
          <thead className="sticky top-0 bg-[#0d1914] text-emerald-400 z-10">
            <tr>
              <th className="w-6 border border-emerald-900/50 py-0.5">#</th>
              {SHEET_COLS.map((c) => (
                <th key={c} className="border border-emerald-900/50 py-0.5 px-1">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.slice(0, visibleRows).map((row, r) => (
              <tr key={r}>
                <td className="text-center text-emerald-600 border border-emerald-900/40 bg-[#0a1410]">
                  {r + 1}
                </td>
                {row.map((raw, c) => {
                  const isSel = selected.r === r && selected.c === c;
                  const val = evaluated[r][c];
                  const isFormula = raw.trim().startsWith('=');
                  const isErr = typeof val === 'string' && val.startsWith('#');
                  return (
                    <td
                      key={c}
                      onClick={() => setSelected({ r, c })}
                      title={isFormula ? `${raw} → ${val}` : String(val)}
                      className={`border px-1 py-0.5 text-right truncate max-w-[60px] cursor-pointer ${
                        isSel
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50 font-bold'
                          : isErr
                            ? 'border-emerald-900/40 text-rose-400'
                            : isFormula
                              ? 'border-emerald-900/40 text-sky-200 hover:bg-emerald-950/50'
                              : 'border-emerald-900/40 text-emerald-200/90 hover:bg-emerald-950/50'
                      }`}
                    >
                      {typeof val === 'number' ? formatNum(val, 5) : val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visibleRows < SHEET_MAX_ROWS && (
        <button
          type="button"
          onClick={() => setVisibleRows((v) => Math.min(SHEET_MAX_ROWS, v + 15))}
          className="w-full py-0.5 rounded bg-emerald-950/60 hover:bg-emerald-900/50 text-emerald-400 text-[10px] cursor-pointer"
        >
          Show more rows ({visibleRows}/{SHEET_MAX_ROWS})
        </button>
      )}
    </div>
  );
};
