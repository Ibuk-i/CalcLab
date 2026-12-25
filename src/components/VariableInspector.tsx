import React from 'react';
import { Trash2, X, Save } from 'lucide-react';
import { formatComplexDual, formatNum, math } from '../engine/mathEngine';
import type { AngleUnit, ResultDisplay, VariableScope } from '../engine/types';

interface VariableInspectorProps {
  mode: 'STO' | 'RCL';
  scope: VariableScope;
  angleUnit: AngleUnit;
  committedResult: ResultDisplay | null;
  fxExpr: string;
  gxExpr: string;
  onStoreVar: (name: string) => void;
  onRecallVar: (name: string) => void;
  onEditVar: (name: string, val: number) => void;
  onClearAll: () => void;
  onClose: () => void;
}

const VAR_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'x', 'y', 'M'] as const;

function formatScopeValue(val: unknown, angleUnit: AngleUnit): string {
  if (val === undefined || val === null) return '0';
  if (typeof val === 'number') return formatNum(val, 7);
  if (math.isComplex(val)) {
    const dual = formatComplexDual(val, angleUnit);
    return Math.abs(val.im) < 1e-12 ? dual.rectText : `${dual.rectText} (${dual.polarText})`;
  }
  if (math.isUnit(val)) {
    return val.format({ precision: 6 });
  }
  return String(val);
}

export const VariableInspector: React.FC<VariableInspectorProps> = ({
  mode,
  scope,
  angleUnit,
  committedResult,
  fxExpr,
  gxExpr,
  onStoreVar,
  onRecallVar,
  onEditVar,
  onClearAll,
  onClose,
}) => {
  const canStore =
    mode === 'STO' &&
    committedResult &&
    !committedResult.isError &&
    committedResult.rawValue !== null;

  return (
    <div className="absolute inset-0 z-30 bg-[#08100d]/95 backdrop-blur-sm p-3 flex flex-col rounded-xl border border-rose-500/40">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-rose-300">
          {mode === 'STO' ? 'STO — Pick Variable to Save' : 'RCL — Persistent Variables'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClearAll}
            title="Reset all variables to 0"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono text-rose-400 hover:bg-rose-950/50 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {mode === 'STO' && (
        <div className="mb-2 px-2 py-1 rounded bg-[#0d1914] border border-amber-500/35 text-[11px] font-mono">
          {canStore ? (
            <span className="text-amber-200">
              Tap a slot to store <strong className="text-emerald-200">{committedResult.primaryText}</strong>
            </span>
          ) : (
            <span className="text-amber-400/80">
              Evaluate an expression first (=) to store its result.
            </span>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto grid grid-cols-3 gap-1.5 content-start">
        {VAR_NAMES.map((name) => {
          const val = scope[name];
          const display = formatScopeValue(val, angleUnit);
          return (
            <div
              key={name}
              onClick={() => {
                if (mode === 'STO') {
                  if (canStore) onStoreVar(name);
                } else {
                  onRecallVar(name);
                }
              }}
              className={`p-1.5 rounded-lg border font-mono cursor-pointer transition-colors ${
                mode === 'STO'
                  ? canStore
                    ? 'bg-[#0f1c17] hover:bg-amber-500/20 border-amber-500/40'
                    : 'bg-[#0d1613] border-emerald-900/40 opacity-60'
                  : 'bg-[#0e1b16] hover:bg-rose-500/15 border-emerald-900/60 hover:border-rose-400/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-400">{name}</span>
                {mode === 'STO' && canStore && (
                  <Save className="w-3 h-3 text-amber-400" />
                )}
              </div>
              <div className="mt-0.5 text-[10px] text-emerald-100 truncate" title={display}>
                {display}
              </div>
              {mode === 'RCL' && typeof (val ?? 0) === 'number' && (
                <input
                  type="text"
                  defaultValue={String(val ?? 0)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num)) onEditVar(name, num);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const num = Number((e.target as HTMLInputElement).value);
                      if (Number.isFinite(num)) onEditVar(name, num);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="mt-1 w-full px-1 py-0.5 rounded bg-[#07100c] border border-emerald-900/60 text-[10px] text-emerald-200 outline-none focus:border-rose-400"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Stored Ans & f(x) / g(x) Summary */}
      <div className="mt-2 pt-1.5 border-t border-emerald-900/50 flex flex-col gap-1 text-[10px] font-mono">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sky-400 font-bold">Ans</span>
          <button
            type="button"
            onClick={() => onRecallVar('Ans')}
            className="text-emerald-200 truncate hover:underline cursor-pointer"
          >
            {formatScopeValue(scope.Ans, angleUnit)}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-emerald-500">f(x) = <span className="text-emerald-200">{fxExpr}</span></span>
          <span className="text-sky-400 truncate">g(x) = <span className="text-sky-200">{gxExpr}</span></span>
        </div>
      </div>
    </div>
  );
};
