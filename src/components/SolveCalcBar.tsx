import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Play, RotateCcw, X } from 'lucide-react';
import { FixPill, StepsDrawer } from './StepsDrawer';
import { safeScalarExpression } from '../lib/calculationHints';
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
  onFixExpression: (expression: string) => void;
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
  onFixExpression,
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

  const draftName = detectedVars.find(name => promptError?.startsWith(name+':') || promptError?.startsWith(name+' guess:'));
  const draftError = (
    <div className="text-lab-alpha text-[10.5px] empty:hidden">
      {promptError}
      <FixPill expression={draftName ? getDraft(draftName) : expression} mode={mode+' input '+(draftName ?? 'equation')+' '+angleUnit}
        error={promptError && /syntax error|math error/i.test(promptError)?promptError:null}
        onApply={fixed=>{
          if (!draftName) {
            const sides = fixed.split('=');
            if (sides.length > 2 || !sides.every(side => safeScalarExpression(side, formulas.map(f=>f.name))) ||
                !detectExpressionVariables(fixed).includes(solveTarget)) {
              throw new Error('The proposed equation could not be verified.');
            }
            onFixExpression(fixed);
            setPromptError(null);
            return;
          }
          if(!safeScalarExpression(fixed,formulas.map(f=>f.name)) || !evalDraftValue(fixed,scope).ok)
            throw new Error('No usable correction was found.');
          setDrafts(prev=>({...prev,[draftName]:fixed}));
          setPromptError(null);
        }}/>
    </div>
  );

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
    <div className="p-2.5 rounded-lg bg-lab-bar border border-lab-border/60 space-y-2 text-[11px] font-mono">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
              mode === 'SOLVE'
                ? 'bg-lab-accent/20 text-lab-soft border border-lab-accent/40'
                : 'bg-lab-action-hover/20 text-lab-soft border border-lab-ink/40'
            }`}
          >
            {mode}
          </span>
          <span className="text-lab-soft truncate text-[10.5px]">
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
          className="text-lab-muted hover:text-lab-soft cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* No Variables Case */}
      {detectedVars.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-lab-soft">
            {mode === 'SOLVE'
              ? 'Variable ERROR — add a variable (e.g. x² + B = 0)'
              : 'No variables detected — evaluate formula directly.'}
          </span>
          {mode === 'CALC' && (
            <button
              type="button"
              onClick={() => onEvaluateWithVars(scope)}
              className="px-2.5 py-1 rounded bg-lab-action hover:bg-lab-action-hover text-lab-light font-bold cursor-pointer shrink-0"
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
                      ? 'bg-lab-action-hover/30 border-lab-ink text-lab-light font-bold'
                      : 'bg-lab-deep border-lab-deep/60 text-lab-ink hover:border-lab-border'
                  }`}
                >
                  {v}={getDraft(v)}
                </button>
              );
            })}
          </div>

          {!calcDone ? (
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center gap-1.5 bg-lab-deep px-2 py-1 rounded border border-lab-border/60">
                <span className="text-lab-alpha font-bold shrink-0">{currentVar} =</span>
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
                  className="flex-1 min-w-0 bg-transparent text-lab-light outline-none text-xs"
                  placeholder="value or expr"
                />
                <span className="text-[9.5px] text-lab-muted shrink-0">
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
                  className="p-1.5 rounded bg-lab-deep/70 hover:bg-lab-bar/60 text-lab-soft border border-lab-border/60 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleCalcStepSubmit}
                className="px-2.5 py-1.5 rounded bg-lab-action hover:bg-lab-action-hover text-lab-light font-bold cursor-pointer flex items-center gap-1 shrink-0"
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
            <div className="flex items-center justify-between gap-2 bg-lab-deep/35 px-2 py-1.5 rounded border border-lab-border/50">
              <span className="text-[10.5px] text-lab-soft flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-lab-ink" />
                Evaluated — formula preserved
              </span>
              <button
                type="button"
                onClick={() => {
                  setCalcDone(false);
                  setStepIdx(0);
                  setPromptError(null);
                }}
                className="px-2 py-0.5 rounded bg-lab-frame/60 hover:bg-lab-action/60 text-lab-light text-[10px] font-bold cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Re-run
              </button>
            </div>
          )}

          {draftError}
        </div>
      ) : (
        /* ========================= SEQUENTIAL SOLVE ========================= */
        <div className="space-y-2">
          {/* Pick variable to solve for */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[9.5px] text-lab-accent mr-0.5">Solve for:</span>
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
                      ? 'bg-lab-accent/30 border-lab-accent text-lab-light'
                      : isStep
                        ? 'bg-lab-bar/50 border-lab-ink/60 text-lab-light'
                        : 'bg-lab-deep border-lab-deep/60 text-lab-ink hover:border-lab-border'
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
            <div className="flex-1 flex items-center gap-1.5 bg-lab-deep px-2 py-1 rounded border border-lab-border/55">
              <span className="text-lab-soft font-bold shrink-0">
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
                className="flex-1 min-w-0 bg-transparent text-lab-light outline-none text-xs"
              />
              <span className="text-[9.5px] text-lab-muted shrink-0">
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
                className="p-1.5 rounded bg-lab-deep/70 hover:bg-lab-bar/60 text-lab-soft border border-lab-border/60 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleSolveStepSubmit}
              className="px-2.5 py-1.5 rounded bg-lab-accent hover:bg-lab-accent text-lab-dark-text font-bold cursor-pointer flex items-center gap-1 shrink-0"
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
                      ? 'border-lab-accent/60 text-lab-soft bg-lab-deep/30'
                      : 'border-lab-deep/50 text-lab-ink bg-lab-deep'
                  }`}
                >
                  {v === solveTarget ? `${v}₀` : v}={getDraft(v)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleRunSolve()}
                className="ml-auto px-1.5 py-0.5 rounded bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-soft border border-lab-accent/40 font-bold cursor-pointer"
              >
                Run Now
              </button>
            </div>
          )}

          {draftError}

          {/* Solution + Residual (fx-991EX style: x = ..., L - R = ...) */}
          {solveResult && (
            <div className="p-2 rounded bg-lab-deep border border-lab-accent/50 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 items-baseline">
              <div className="text-lab-light font-bold text-xs">
                <span className="text-lab-soft mr-1.5">{solveResult.variable} =</span>
                {solveResult.value}
              </div>
              <span className="text-[9.5px] text-lab-muted">{solveResult.iterations} iter</span>
              <div className="col-span-2 text-[10.5px] text-lab-soft flex items-center justify-between pt-0.5 border-t border-lab-deep/40">
                <span>
                  <span className="text-lab-ink mr-1">L − R =</span>
                  {solveResult.residual}
                </span>
                <span className="text-[9px] text-lab-muted">Saved to {solveResult.variable}</span>
              </div>
            </div>
          )}
          {solveResult && <StepsDrawer mode="SOLVE" angleUnit={angleUnit}
            expression={expression} result={solveResult.variable+' = '+solveResult.value}/>}
        </div>
      )}
    </div>
  );
};
