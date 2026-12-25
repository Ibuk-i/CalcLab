import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Play, RotateCcw, X } from 'lucide-react';
import {
  cleanZero,
  detectExpressionVariables,
  evaluateExpression,
  formatNum,
  solveNewtonRaphson,
} from '../engine/mathEngine';
import type { AngleUnit, CalcMode, CustomFormula, VariableScope } from '../engine/types';

interface SolveCalcBarProps {
  mode: 'CALC' | 'SOLVE';
  calcMode: CalcMode;
  expression: string;
  angleUnit: AngleUnit;
  scope: VariableScope;
  formulas: CustomFormula[];
  onUpdateScope: (updates: VariableScope) => void;
  onEvaluateWithVars: (overrideScope?: VariableScope) => void;
  onClose: () => void;
}

function formatScopeVal(val: unknown): string {
  if (val === undefined || val === null) return '0';
  if (typeof val === 'number') return formatNum(val, 8);
  if (typeof val === 'object' && val !== null && 're' in val && 'im' in val) {
    const c = val as { re: number; im: number };
    const re = cleanZero(c.re);
    const im = cleanZero(c.im);
    if (im === 0) return formatNum(re, 7);
    if (re === 0) return `${formatNum(im, 7)}i`;
    return `${formatNum(re, 6)}${im < 0 ? '-' : '+'}${formatNum(Math.abs(im), 6)}i`;
  }
  return String(val);
}

function formatResidual(r: number): string {
  const c = cleanZero(r);
  if (Math.abs(c) < 1e-12) return '0';
  if (Math.abs(c) < 1e-5) return c.toExponential(4).replace(/\.?0+e/, 'e');
  return formatNum(c, 8);
}

export const SolveCalcBar: React.FC<SolveCalcBarProps> = ({
  mode,
  calcMode,
  expression,
  angleUnit,
  scope,
  formulas,
  onUpdateScope,
  onEvaluateWithVars,
  onClose,
}) => {
  const detectedVars = useMemo(() => detectExpressionVariables(expression), [expression]);

  // Build initial drafts from current scope
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const v of detectedVars) {
      init[v] = formatScopeVal(scope[v] ?? 0);
    }
    return init;
  });
  const [stepIdxRaw, setStepIdx] = useState<number>(0);
  const [solveTargetRaw, setSolveTarget] = useState<string>(() =>
    detectedVars.includes('x') ? 'x' : detectedVars[0] ?? 'x'
  );
  const [calcDone, setCalcDone] = useState<boolean>(false);
  const [solveResult, setSolveResult] = useState<{
    variable: string;
    value: string;
    residual: string;
    iterations: number;
  } | null>(null);
  const [promptError, setPromptError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const solveTarget = detectedVars.includes(solveTargetRaw)
    ? solveTargetRaw
    : detectedVars.includes('x')
      ? 'x'
      : detectedVars[0] ?? 'x';
  const stepIdx = detectedVars.length > 0 ? Math.min(stepIdxRaw, detectedVars.length - 1) : 0;
  const getDraft = (v: string) => drafts[v] ?? formatScopeVal(scope[v] ?? 0);

  // Focus & select input whenever moving to a new variable step
  useEffect(() => {
    if (!calcDone && detectedVars.length > 0) {
      const id = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
      return () => clearTimeout(id);
    }
  }, [stepIdx, calcDone, detectedVars.length]);

  const currentVar = detectedVars[stepIdx] ?? solveTarget;
  const activeDraft = getDraft(currentVar);

  const evalDraftValue = (raw: string, baseScope: VariableScope): { ok: true; value: unknown } | { ok: false; error: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: 0 };
    const res = evaluateExpression(trimmed, angleUnit, calcMode, baseScope, formulas);
    if (res.isError || res.rawValue === null) {
      return { ok: false, error: res.errorMessage || `Invalid value "${trimmed}"` };
    }
    return { ok: true, value: res.rawValue };
  };

  const commitAllDrafts = (): { ok: true; nextScope: VariableScope } | { ok: false; error: string } => {
    const updates: VariableScope = {};
    let runningScope: VariableScope = { ...scope };
    for (const v of detectedVars) {
      const parsed = evalDraftValue(getDraft(v), runningScope);
      if (!parsed.ok) {
        return { ok: false, error: `${v}: ${parsed.error}` };
      }
      updates[v] = parsed.value;
      runningScope = { ...runningScope, [v]: parsed.value };
    }
    onUpdateScope(updates);
    return { ok: true, nextScope: runningScope };
  };

  const handleRunSolve = (overrideTarget?: string) => {
    setPromptError(null);
    setSolveResult(null);
    const target = overrideTarget ?? solveTarget;
    if (detectedVars.length === 0) {
      setPromptError('Variable ERROR (no variable in equation)');
      return;
    }

    // Build scope for all non-target variables
    const updates: VariableScope = {};
    let runningScope: VariableScope = { ...scope };
    for (const v of detectedVars) {
      if (v === target) continue;
      const parsed = evalDraftValue(getDraft(v), runningScope);
      if (!parsed.ok) {
        setPromptError(`${v}: ${parsed.error}`);
        return;
      }
      updates[v] = parsed.value;
      runningScope = { ...runningScope, [v]: parsed.value };
    }

    // Parse initial guess for target variable
    const guessParsed = evalDraftValue(drafts[target] ?? formatScopeVal(scope[target] ?? 1), runningScope);
    if (!guessParsed.ok) {
      setPromptError(`${target} guess: ${guessParsed.error}`);
      return;
    }
    const guessNum =
      typeof guessParsed.value === 'number'
        ? guessParsed.value
        : typeof guessParsed.value === 'object' && guessParsed.value !== null && 're' in guessParsed.value
          ? Number((guessParsed.value as { re: number }).re)
          : 1;

    const res = solveNewtonRaphson(expression, guessNum, angleUnit, runningScope, formulas, target);
    if ('error' in res) {
      setPromptError(res.error);
      return;
    }

    const finalUpdates: VariableScope = { ...updates, [target]: res.x };
    onUpdateScope(finalUpdates);
    setDrafts((prev) => ({ ...prev, [target]: formatNum(res.x, 10) }));
    setSolveResult({
      variable: target,
      value: formatNum(res.x, 10),
      residual: formatResidual(res.residual),
      iterations: res.iterations,
    });
  };

  const handleCalcStepSubmit = () => {
    setPromptError(null);
    if (detectedVars.length === 0) {
      onEvaluateWithVars(scope);
      setCalcDone(true);
      return;
    }

    // Validate & store the current variable immediately
    const parsed = evalDraftValue(activeDraft, scope);
    if (!parsed.ok) {
      setPromptError(`${currentVar}: ${parsed.error}`);
      return;
    }
    onUpdateScope({ [currentVar]: parsed.value });

    if (stepIdx < detectedVars.length - 1) {
      setStepIdx((i) => i + 1);
      return;
    }

    // Last variable -> evaluate the whole formula without erasing it!
    const committed = commitAllDrafts();
    if (!committed.ok) {
      setPromptError(committed.error);
      return;
    }
    onEvaluateWithVars(committed.nextScope);
    setCalcDone(true);
  };

  const handleSolveStepSubmit = () => {
    setPromptError(null);
    if (detectedVars.length === 0) {
      setPromptError('Variable ERROR (no variable in equation)');
      return;
    }
    const parsed = evalDraftValue(activeDraft, scope);
    if (!parsed.ok) {
      setPromptError(`${currentVar}: ${parsed.error}`);
      return;
    }
    if (currentVar !== solveTarget) {
      onUpdateScope({ [currentVar]: parsed.value });
    }
    if (stepIdx < detectedVars.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      handleRunSolve();
    }
  };

  const hasEquals = expression.includes('=');

  return (
    <div className="p-2.5 rounded-lg bg-[#0b1411] border border-emerald-700/60 space-y-2 text-[11px] font-mono">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
              mode === 'SOLVE'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            }`}
          >
            {mode}
          </span>
          <span className="text-emerald-200/80 truncate text-[10.5px]">
            {expression.trim()
              ? mode === 'SOLVE' && !hasEquals
                ? `${expression.trim()} = 0`
                : expression.trim()
              : 'Enter an expression above'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close (AC)"
          className="text-slate-400 hover:text-slate-200 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* No Variables Case */}
      {detectedVars.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-amber-300/90">
            {mode === 'SOLVE'
              ? 'Variable ERROR — add a variable (e.g. x² + B = 0)'
              : 'No variables detected — evaluate formula directly.'}
          </span>
          {mode === 'CALC' && (
            <button
              type="button"
              onClick={() => onEvaluateWithVars(scope)}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shrink-0"
            >
              Eval =
            </button>
          )}
        </div>
      ) : mode === 'CALC' ? (
        /* ========================= SEQUENTIAL CALC ========================= */
        <div className="space-y-1.5">
          {/* Variable progress pills */}
          <div className="flex flex-wrap items-center gap-1">
            {detectedVars.map((v, idx) => {
              const isActive = !calcDone && idx === stepIdx;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setCalcDone(false);
                    setPromptError(null);
                    setStepIdx(idx);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-50 font-bold'
                      : 'bg-[#07100c] border-emerald-900/60 text-emerald-400/90 hover:border-emerald-700'
                  }`}
                >
                  {v}={getDraft(v)}
                </button>
              );
            })}
          </div>

          {!calcDone ? (
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center gap-1.5 bg-[#07100c] px-2 py-1 rounded border border-emerald-600/60">
                <span className="text-rose-400 font-bold shrink-0">{currentVar} =</span>
                <input
                  ref={inputRef}
                  type="text"
                  value={activeDraft}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [currentVar]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === '=') {
                      e.preventDefault();
                      handleCalcStepSubmit();
                    }
                  }}
                  className="flex-1 min-w-0 bg-transparent text-emerald-100 outline-none text-xs"
                  placeholder="value or expr"
                />
                <span className="text-[9.5px] text-emerald-600 shrink-0">
                  {stepIdx + 1}/{detectedVars.length}
                </span>
              </div>

              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPromptError(null);
                    setStepIdx((i) => Math.max(0, i - 1));
                  }}
                  title="Previous variable"
                  className="p-1.5 rounded bg-emerald-950/70 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleCalcStepSubmit}
                className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer flex items-center gap-1 shrink-0"
              >
                {stepIdx < detectedVars.length - 1 ? (
                  <>
                    Next <ArrowRight className="w-3 h-3" />
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" /> Eval
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 bg-emerald-950/35 px-2 py-1.5 rounded border border-emerald-700/50">
              <span className="text-[10.5px] text-emerald-300 flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Evaluated — formula preserved
              </span>
              <button
                type="button"
                onClick={() => {
                  setCalcDone(false);
                  setStepIdx(0);
                  setPromptError(null);
                }}
                className="px-2 py-0.5 rounded bg-emerald-800/60 hover:bg-emerald-700/60 text-emerald-100 text-[10px] font-bold cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Re-run
              </button>
            </div>
          )}

          {promptError && <div className="text-rose-400 text-[10px]">{promptError}</div>}
        </div>
      ) : (
        /* ========================= SEQUENTIAL SOLVE ========================= */
        <div className="space-y-2">
          {/* Pick variable to solve for */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[9.5px] text-amber-400/90 mr-0.5">Solve for:</span>
            {detectedVars.map((v, idx) => {
              const isTarget = solveTarget === v;
              const isStep = idx === stepIdx;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setSolveTarget(v);
                    setStepIdx(idx);
                    setSolveResult(null);
                    setPromptError(null);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer font-bold transition-colors ${
                    isTarget
                      ? 'bg-amber-500/30 border-amber-400 text-amber-100'
                      : isStep
                        ? 'bg-emerald-900/50 border-emerald-500/60 text-emerald-100'
                        : 'bg-[#07100c] border-emerald-900/60 text-emerald-400 hover:border-emerald-700'
                  }`}
                >
                  {v}
                  {isTarget ? ' ★' : ''}
                </button>
              );
            })}
          </div>

          {/* Sequential prompt for initial guess (target) & other variables */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 bg-[#07100c] px-2 py-1 rounded border border-amber-600/55">
              <span className="text-amber-300 font-bold shrink-0">
                {currentVar === solveTarget ? `${currentVar}₀ (guess) =` : `${currentVar} =`}
              </span>
              <input
                ref={inputRef}
                type="text"
                value={activeDraft}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [currentVar]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    handleSolveStepSubmit();
                  }
                }}
                className="flex-1 min-w-0 bg-transparent text-emerald-100 outline-none text-xs"
              />
              <span className="text-[9.5px] text-emerald-600 shrink-0">
                {stepIdx + 1}/{detectedVars.length}
              </span>
            </div>

            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPromptError(null);
                  setStepIdx((i) => Math.max(0, i - 1));
                }}
                title="Previous variable"
                className="p-1.5 rounded bg-emerald-950/70 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/60 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleSolveStepSubmit}
              className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer flex items-center gap-1 shrink-0"
            >
              {stepIdx < detectedVars.length - 1 ? (
                <>
                  Next <ArrowRight className="w-3 h-3" />
                </>
              ) : (
                <>Solve {solveTarget}</>
              )}
            </button>
          </div>

          {/* Direct variable strip for quick editing */}
          {detectedVars.length > 1 && (
            <div className="flex flex-wrap gap-1 text-[9.5px]">
              {detectedVars.map((v, idx) => (
                <button
                  key={`chip-${v}`}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                    idx === stepIdx
                      ? 'border-amber-500/60 text-amber-200 bg-amber-950/30'
                      : 'border-emerald-900/50 text-emerald-500 bg-[#07100c]'
                  }`}
                >
                  {v === solveTarget ? `${v}₀` : v}={getDraft(v)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleRunSolve()}
                className="ml-auto px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-500/40 font-bold cursor-pointer"
              >
                Run Now
              </button>
            </div>
          )}

          {promptError && <div className="text-rose-400 text-[10.5px]">{promptError}</div>}

          {/* Solution + Residual (fx-991EX style: x = ..., L - R = ...) */}
          {solveResult && (
            <div className="p-2 rounded bg-[#07100c] border border-amber-500/50 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 items-baseline">
              <div className="text-emerald-100 font-bold text-xs">
                <span className="text-amber-300 mr-1.5">{solveResult.variable} =</span>
                {solveResult.value}
              </div>
              <span className="text-[9.5px] text-emerald-600">{solveResult.iterations} iter</span>
              <div className="col-span-2 text-[10.5px] text-emerald-300/90 flex items-center justify-between pt-0.5 border-t border-emerald-900/40">
                <span>
                  <span className="text-emerald-500 mr-1">L − R =</span>
                  {solveResult.residual}
                </span>
                <span className="text-[9px] text-emerald-600">Saved to {solveResult.variable}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
