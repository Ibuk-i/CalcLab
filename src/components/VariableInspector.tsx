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
    <div className="absolute inset-0 z-30 bg-lab-deep/95 backdrop-blur-sm p-3 flex flex-col rounded-xl border border-lab-alpha/40">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-lab-soft">
          {mode === 'STO' ? 'STO — Pick Variable to Save' : 'RCL — Persistent Variables'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClearAll}
            title="Reset all variables to 0"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono text-lab-alpha hover:bg-lab-deep/50 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-lab-ink hover:bg-lab-bar/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {mode === 'STO' && (
        <div className="mb-2 px-2 py-1 rounded bg-lab-bar border border-lab-accent/35 text-[11px] font-mono">
          {canStore ? (
            <span className="text-lab-soft">
              Tap a slot to store <strong className="text-lab-soft">{committedResult.primaryText}</strong>
            </span>
          ) : (
            <span className="text-lab-accent">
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
                    ? 'bg-lab-bar hover:bg-lab-accent/20 border-lab-accent/40'
                    : 'bg-lab-bar border-lab-deep/40 opacity-60'
                  : 'bg-lab-bar hover:bg-lab-alpha/15 border-lab-deep/60 hover:border-lab-alpha/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-lab-alpha">{name}</span>
                {mode === 'STO' && canStore && (
                  <Save className="w-3 h-3 text-lab-accent" />
                )}
              </div>
              <div className="mt-0.5 text-[10px] text-lab-light truncate" title={display}>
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
                  className="mt-1 w-full px-1 py-0.5 rounded bg-lab-deep border border-lab-deep/60 text-[10px] text-lab-soft outline-none focus:border-lab-alpha"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Stored Ans & f(x) / g(x) Summary */}
      <div className="mt-2 pt-1.5 border-t border-lab-deep/50 flex flex-col gap-1 text-[10px] font-mono">
        <div className="flex items-center justify-between gap-2">
          <span className="text-lab-base font-bold">Ans</span>
          <button
            type="button"
            onClick={() => onRecallVar('Ans')}
            className="text-lab-soft truncate hover:underline cursor-pointer"
          >
            {formatScopeValue(scope.Ans, angleUnit)}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-lab-ink">f(x) = <span className="text-lab-soft">{fxExpr}</span></span>
          <span className="text-lab-base truncate">g(x) = <span className="text-lab-soft">{gxExpr}</span></span>
        </div>
      </div>
    </div>
  );
};
