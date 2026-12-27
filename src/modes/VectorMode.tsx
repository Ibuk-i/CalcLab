import { FixPill, StepsDrawer } from '../components/StepsDrawer';
import { describeOperands } from '../lib/calculationHints';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Copy,
  Edit3,
  MoveUpRight,
  Play,
  Trash2,
} from 'lucide-react';
import {
  evaluateVectorExpression,
  type ModeBridgeHandlers,
  type StoredVector,
  type VectorBank,
  type VectorEvalOutcome,
  type VectorOptnAction,
  type VectorSlot,
} from '../engine/matrixVectorEngine';
import type { AngleUnit } from '../engine/types';

interface VectorPanelProps {
  angleUnit: AngleUnit;
  bridgeRef?: React.MutableRefObject<ModeBridgeHandlers>;
  onOpenOptn?: () => void;
}

type VectorView = 'DEFINE' | 'EDIT_PICK' | 'EDIT' | 'CALC';

const SLOTS: VectorSlot[] = ['VctA', 'VctB', 'VctC', 'VctD'];
const BANK_KEY = 'fx991ex_pwa_vector_bank_v1';
const ANS_KEY = 'fx991ex_pwa_vector_ans_v1';

const resizeVec = (prev: string[], dim: 2 | 3): string[] =>
  Array.from({ length: dim }, (_, i) => typeof prev[i] === 'string' ? prev[i] : '');

function getDefaultBank(): VectorBank {
  return {
    VctA: { dim: 2, cells: ['', ''] },
    VctB: { dim: 2, cells: ['', ''] },
    VctC: { dim: 3, cells: ['', '', ''] },
    VctD: { dim: 3, cells: ['', '', ''] },
  };
}

function loadBank(): VectorBank {
  try {
    const raw = localStorage.getItem(BANK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VectorBank>;
      const fallback = getDefaultBank();
      const result: VectorBank = { ...fallback };
      for (const s of SLOTS) {
        const v = parsed[s];
        if (v && (v.dim === 2 || v.dim === 3) && Array.isArray(v.cells)) {
          result[s] = { dim: v.dim, cells: resizeVec(v.cells, v.dim) };
        }
      }
      return result;
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultBank();
}

function loadVctAns(): StoredVector | null {
  try {
    const raw = localStorage.getItem(ANS_KEY);
    if (raw) {
      const v = JSON.parse(raw) as StoredVector | null;
      if (v && (v.dim === 2 || v.dim === 3) && Array.isArray(v.cells)) {
        return { dim: v.dim, cells: resizeVec(v.cells, v.dim) };
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export const VectorPanel: React.FC<VectorPanelProps> = ({
  angleUnit,
  bridgeRef,
  onOpenOptn,
}) => {
  const [bank, setBank] = useState<VectorBank>(() => loadBank());
  const [vctAns, setVctAns] = useState<StoredVector | null>(() => loadVctAns());
  const [view, setView] = useState<VectorView>('DEFINE');

  // Define wizard state (fx-991EX: pick VctA-D -> dim 2 or 3 -> Editor)
  const [defineSlot, setDefineSlot] = useState<VectorSlot | null>(null);

  // Editor state
  const [activeSlot, setActiveSlot] = useState<VectorSlot>('VctA');
  const [stoMenuOpen, setStoMenuOpen] = useState(false);
  const cellRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Calculation screen state
  const [expr, setExpr] = useState<string>('');
  const [lastExprLabel, setLastExprLabel] = useState<string>('');
  const [derivation, setDerivation] = useState({expression:'', angleUnit});
  const calculationMode = 'VECTOR';
  const [calcResult, setCalcResult] = useState<VectorEvalOutcome | null>(null);
  const [showingVctAnsScreen, setShowingVctAnsScreen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const exprInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(BANK_KEY, JSON.stringify(bank));
    } catch {
      // ignore storage errors
    }
  }, [bank]);

  useEffect(() => {
    try {
      if (vctAns) localStorage.setItem(ANS_KEY, JSON.stringify(vctAns));
      else localStorage.removeItem(ANS_KEY);
    } catch {
      // ignore storage errors
    }
  }, [vctAns]);

  const finalizeDefine = useCallback((slot: VectorSlot, dim: 2 | 3) => {
    setBank((prev) => ({
      ...prev,
      [slot]: {
        dim,
        cells: resizeVec(prev[slot].cells, dim),
      },
    }));
    setActiveSlot(slot);
    setDefineSlot(null);
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT');
    setTimeout(() => cellRefs.current[0]?.focus(), 0);
  }, []);

  const openDefineWizard = useCallback(() => {
    setDefineSlot(null);
    setStoMenuOpen(false);
    setError(null);
    setView('DEFINE');
  }, []);

  const openEditPicker = useCallback(() => {
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT_PICK');
  }, []);

  const openEditor = useCallback((slot: VectorSlot) => {
    setActiveSlot(slot);
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT');
    setTimeout(() => cellRefs.current[0]?.focus(), 0);
  }, []);

  const openCalcScreen = useCallback((focusInput = true) => {
    setStoMenuOpen(false);
    setError(null);
    setView('CALC');
    if (focusInput) {
      setTimeout(() => exprInputRef.current?.focus(), 0);
    }
  }, []);

  const copyVectorToSlot = useCallback((source: StoredVector, dest: VectorSlot) => {
    setBank((prev) => ({
      ...prev,
      [dest]: {
        dim: source.dim,
        cells: [...source.cells],
      },
    }));
    setActiveSlot(dest);
    setStoMenuOpen(false);
    setShowingVctAnsScreen(false);
    setError(null);
    setView('EDIT');
  }, []);

  const insertCalcToken = useCallback(
    (token: string) => {
      setError(null);
      setView('CALC');
      const isCarryOp = /^\s*[+−\-×*÷/·•]/.test(token);
      const input = exprInputRef.current;

      setExpr((prev) => {
        if (showingVctAnsScreen && calcResult?.kind === 'vector') {
          const next = isCarryOp ? `VctAns${token}` : token;
          setShowingVctAnsScreen(false);
          setTimeout(() => {
            exprInputRef.current?.focus();
            exprInputRef.current?.setSelectionRange(next.length, next.length);
          }, 0);
          return next;
        }
        if (input && document.activeElement === input) {
          const start = input.selectionStart ?? prev.length;
          const end = input.selectionEnd ?? prev.length;
          const next = prev.slice(0, start) + token + prev.slice(end);
          const pos = start + token.length;
          setTimeout(() => {
            input.focus();
            input.setSelectionRange(pos, pos);
          }, 0);
          return next;
        }
        const next = prev + token;
        setTimeout(() => {
          exprInputRef.current?.focus();
          exprInputRef.current?.setSelectionRange(next.length, next.length);
        }, 0);
        return next;
      });
    },
    [showingVctAnsScreen, calcResult]
  );

  const evaluateCalc = useCallback(() => {
    setError(null);
    if (!expr.trim()) {
      setError('Syntax ERROR: enter a vector expression');
      return;
    }
    try {
      const outcome = evaluateVectorExpression(expr, bank, vctAns, angleUnit);
      setDerivation({expression: describeOperands(expr, bank, 'VctAns', vctAns), angleUnit});
      setLastExprLabel(expr.trim());
      setCalcResult(outcome);
      if (outcome.kind === 'vector') {
        setVctAns(outcome.stored);
        setShowingVctAnsScreen(true);
      } else {
        setShowingVctAnsScreen(false);
      }
    } catch (e) {
      setCalcResult(null);
      setShowingVctAnsScreen(false);
      setError(e instanceof Error ? e.message : 'Syntax ERROR');
    }
  }, [expr, bank, vctAns, angleUnit]);

  const updateCell = (i: number, val: string) => {
    setBank((prev) => ({
      ...prev,
      [activeSlot]: {
        ...prev[activeSlot],
        cells: prev[activeSlot].cells.map((c, idx) => (idx === i ? val : c)),
      },
    }));
  };

  const clearToZero = () => {
    setBank((prev) => ({
      ...prev,
      [activeSlot]: {
        ...prev[activeSlot],
        cells: Array.from({ length: prev[activeSlot].dim }, () => '0'),
      },
    }));
    setError(null);
  };

  const handleCellKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const dim = bank[activeSlot].dim;
    if (e.key === 'Enter') {
      e.preventDefault();
      cellRefs.current[(idx + 1) % dim]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      openCalcScreen();
    }
  };

  // Register OPTN + Keypad bridge handlers
  useEffect(() => {
    if (!bridgeRef) return;
    const handleOptn = (action: VectorOptnAction) => {
      if (action.type === 'DEFINE') openDefineWizard();
      else if (action.type === 'EDIT') openEditPicker();
      else if (action.type === 'INSERT') insertCalcToken(action.token);
    };

    bridgeRef.current = {
      vectorOptn: handleOptn,
      ac: () => {
        if (stoMenuOpen) {
          setStoMenuOpen(false);
          return true;
        }
        if (view !== 'CALC') {
          openCalcScreen(true);
          return true;
        }
        if (expr) {
          setExpr('');
          setError(null);
          return true;
        }
        if (calcResult || error) {
          setCalcResult(null);
          setShowingVctAnsScreen(false);
          setError(null);
          return true;
        }
        return true;
      },
      eval: () => {
        if (view === 'CALC') {
          evaluateCalc();
          return true;
        }
        return false;
      },
      insert: (token: string) => {
        if (view === 'CALC') {
          if (showingVctAnsScreen && calcResult?.kind === 'vector') {
            insertCalcToken(token);
            return true;
          }
          if (document.activeElement === exprInputRef.current) {
            return false;
          }
          insertCalcToken(token);
          return true;
        }
        return false;
      },
    };

    return () => {
      if (bridgeRef.current) {
        delete bridgeRef.current.vectorOptn;
        delete bridgeRef.current.ac;
        delete bridgeRef.current.eval;
        delete bridgeRef.current.insert;
      }
    };
  }, [
    bridgeRef,
    view,
    expr,
    calcResult,
    error,
    stoMenuOpen,
    showingVctAnsScreen,
    openDefineWizard,
    openEditPicker,
    openCalcScreen,
    insertCalcToken,
    evaluateCalc,
  ]);

  const current = bank[activeSlot];
  const compLabels = ['x', 'y', 'z'];

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* Top Mode Navigation Bar */}
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-lab-deep/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openDefineWizard}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'DEFINE'
                ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            Define
          </button>
          <button
            type="button"
            onClick={openEditPicker}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'EDIT_PICK' || view === 'EDIT'
                ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => openCalcScreen(true)}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'CALC'
                ? 'bg-lab-base/25 text-lab-light border-lab-base/60'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            <Calculator className="w-2.5 h-2.5" />
            Calc
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenOptn?.()}
          className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-lab-deep/70 text-lab-soft border border-lab-border/50 hover:bg-lab-bar/60 cursor-pointer"
        >
          OPTN
        </button>
      </div>

      {/* ========================= VIEW: DEFINE WIZARD ========================= */}
      {view === 'DEFINE' && (
        <div className="space-y-2.5 bg-lab-deep p-2.5 rounded-lg border border-lab-border/50">
          {!defineSlot ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-lab-soft flex items-center gap-1.5">
                  <MoveUpRight className="w-3.5 h-3.5 text-lab-ink" />
                  Define Vector
                </span>
                <span className="text-[9.5px] text-lab-muted">2D / 3D</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SLOTS.map((slot, idx) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setDefineSlot(slot)}
                    className="flex items-center justify-between px-2.5 py-2 rounded bg-lab-bar hover:bg-lab-bar/40 border border-lab-border/60 text-lab-light cursor-pointer active:scale-95"
                  >
                    <span>
                      <span className="text-lab-ink mr-1.5">{idx + 1}:</span>
                      <span className="font-bold">{slot}</span>
                    </span>
                    <span className="text-[10px] text-lab-ink">
                      {bank[slot].dim}D
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-lab-soft">
                  {defineSlot}: Dimension?
                </span>
                <button
                  type="button"
                  onClick={() => setDefineSlot(null)}
                  className="text-[10px] text-lab-ink hover:text-lab-soft flex items-center gap-0.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([2, 3] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => finalizeDefine(defineSlot, d)}
                    className={`py-3 rounded font-bold text-sm border cursor-pointer active:scale-95 ${
                      bank[defineSlot].dim === d
                        ? 'bg-lab-action-hover/25 border-lab-ink/70 text-lab-light'
                        : 'bg-lab-bar border-lab-border/60 text-lab-soft hover:bg-lab-bar/40'
                    }`}
                  >
                    {d}: {d} Dimensions
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-lab-deep/40 text-[9.5px] text-lab-muted">
            <span>{vctAns ? `VctAns: ${vctAns.dim}D` : 'VctAns: empty'}</span>
            <button
              type="button"
              onClick={() => openCalcScreen(true)}
              className="text-lab-base hover:text-lab-soft font-semibold cursor-pointer"
            >
              AC → Calculation Screen
            </button>
          </div>
        </div>
      )}

      {/* ========================= VIEW: EDIT PICKER ========================= */}
      {view === 'EDIT_PICK' && (
        <div className="space-y-2 bg-lab-deep p-2.5 rounded-lg border border-lab-border/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-lab-soft flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-lab-ink" />
              Edit Vector
            </span>
            <span className="text-[9.5px] text-lab-muted">Pick slot</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SLOTS.map((slot, idx) => (
              <button
                key={slot}
                type="button"
                onClick={() => openEditor(slot)}
                className="flex items-center justify-between px-2.5 py-2 rounded bg-lab-bar hover:bg-lab-bar/40 border border-lab-border/60 text-lab-light cursor-pointer active:scale-95"
              >
                <span>
                  <span className="text-lab-ink mr-1.5">{idx + 1}:</span>
                  <span className="font-bold">{slot}</span>
                </span>
                <span className="text-[10px] text-lab-ink">
                  {bank[slot].dim}D
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ========================= VIEW: VECTOR EDITOR ========================= */}
      {view === 'EDIT' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              {SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setActiveSlot(slot);
                    setStoMenuOpen(false);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                    activeSlot === slot
                      ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                      : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
                  }`}
                >
                  {slot.replace('Vct', '')}
                  <span className="ml-0.5 text-[8.5px] opacity-75">
                    {bank[slot].dim}D
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {([2, 3] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => finalizeDefine(activeSlot, d)}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] cursor-pointer border ${
                    current.dim === d
                      ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60 font-bold'
                      : 'bg-lab-deep/70 text-lab-ink border-lab-deep/60'
                  }`}
                >
                  {d}D
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStoMenuOpen((v) => !v)}
                title="Copy vector to another slot (STO)"
                className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer flex items-center gap-0.5 ${
                  stoMenuOpen
                    ? 'bg-lab-accent/25 text-lab-soft border-lab-accent/60'
                    : 'bg-lab-deep/70 text-lab-soft border-lab-deep/60'
                }`}
              >
                <Copy className="w-2.5 h-2.5" /> STO
              </button>
              <button
                type="button"
                onClick={clearToZero}
                title="Clear to zeros"
                className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-deep/70 text-lab-alpha border border-lab-deep/60 hover:text-lab-soft cursor-pointer"
              >
                0
              </button>
            </div>
          </div>

          {stoMenuOpen && (
            <div className="flex items-center gap-1 bg-lab-deep/25 px-2 py-1 rounded border border-lab-border/40">
              <span className="text-[9.5px] text-lab-soft">Copy {activeSlot} →</span>
              {SLOTS.map((dest) => (
                <button
                  key={dest}
                  type="button"
                  onClick={() => copyVectorToSlot(current, dest)}
                  className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-light border border-lab-accent/40 cursor-pointer font-bold"
                >
                  {dest}
                </button>
              ))}
            </div>
          )}

          {/* Vertical Bracketed Column Vector (matching fx-991EX p.28) */}
          <div className="bg-lab-deep p-2.5 rounded-lg border border-lab-border/50">
            <div className="text-[10px] text-lab-ink mb-1">
              {activeSlot}= ({current.dim}D column vector)
            </div>
            <div className="flex items-stretch max-w-[240px] mx-auto">
              <div className="w-2 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-2 shrink-0" />
              <div className="flex-1 space-y-1">
                {Array.from({ length: current.dim }).map((_, i) => (
                  <div key={`${activeSlot}-${i}`} className="flex items-center gap-2">
                    <span className="w-4 text-[10px] text-lab-ink text-right">
                      {compLabels[i]}
                    </span>
                    <input
                      ref={(el) => {
                        cellRefs.current[i] = el;
                      }}
                      type="text"
                      value={current.cells[i] ?? '0'}
                      onChange={(e) => updateCell(i, e.target.value)}
                      onKeyDown={(e) => handleCellKeyDown(e, i)}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 min-w-0 px-2 py-1 text-center text-xs rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
                    />
                  </div>
                ))}
              </div>
              <div className="w-2 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-2 shrink-0" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCalcScreen(true)}
            className="w-full py-1.5 rounded bg-lab-base/25 hover:bg-lab-base/40 border border-lab-base/50 text-lab-light font-bold text-[10.5px] cursor-pointer"
          >
            AC → Switch to Vector Calculation Screen
          </button>
        </div>
      )}

      {/* ========================= VIEW: CALCULATION SCREEN ========================= */}
      {view === 'CALC' && (
        <div className="space-y-2">
          <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/60 space-y-1.5">
            <div className="flex items-center justify-between text-[9.5px] text-lab-ink">
              <span>Vector Calculation ({angleUnit})</span>
              <span>{vctAns ? `VctAns: ${vctAns.dim}D` : 'VctAns: —'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={exprInputRef}
                type="text"
                value={expr}
                onChange={(e) => {
                  setExpr(e.target.value);
                  setError(null);
                  setShowingVctAnsScreen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    evaluateCalc();
                  }
                }}
                placeholder="e.g. VctA · VctB, VctA × VctB, Angle(VctA,VctB)"
                className="flex-1 min-w-0 px-2 py-1.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-xs font-mono outline-none placeholder:text-lab-muted focus:border-lab-ink"
              />
              {expr && (
                <button
                  type="button"
                  onClick={() => {
                    setExpr('');
                    setError(null);
                    exprInputRef.current?.focus();
                  }}
                  title="Clear expression"
                  className="p-1.5 rounded bg-lab-deep/70 hover:bg-lab-deep/60 text-lab-alpha border border-lab-deep/60 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={evaluateCalc}
                title="Evaluate (=)"
                className="px-2.5 py-1.5 rounded bg-lab-action/80 hover:bg-lab-action-hover text-lab-light font-bold text-xs cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Play className="w-3 h-3" /> =
              </button>
            </div>
          </div>

          {/* Quick fx-991EX Vector Token Chips */}
          <div className="flex flex-wrap gap-1">
            {SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => insertCalcToken(slot)}
                className="px-1.5 py-0.5 rounded bg-lab-bar/45 hover:bg-lab-frame/60 text-lab-soft border border-lab-border/45 text-[10px] cursor-pointer"
              >
                {slot}
              </button>
            ))}
            <button
              type="button"
              onClick={() => insertCalcToken('VctAns')}
              className="px-1.5 py-0.5 rounded bg-lab-bar/40 hover:bg-lab-frame/60 text-lab-soft border border-lab-border/45 text-[10px] cursor-pointer"
            >
              VctAns
            </button>
            {[
              ['· (Dot)', ' · '],
              ['× (Cross)', ' × '],
              ['Abs(', 'Abs('],
              ['Angle(', 'Angle('],
              ['UnitV(', 'UnitV('],
              [',', ', '],
            ].map(([label, tok]) => (
              <button
                key={label}
                type="button"
                onClick={() => insertCalcToken(tok)}
                className="px-1.5 py-0.5 rounded bg-lab-bar hover:bg-lab-frame/50 text-lab-soft border border-lab-border/55 text-[10px] cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="text-lab-soft text-[11px] empty:hidden">
            {error}
            <FixPill expression={expr} mode={calculationMode} error={error} onApply={fixed => {
              evaluateVectorExpression(fixed, bank, vctAns, angleUnit);
              setExpr(fixed);
              setCalcResult(null);
              setShowingVctAnsScreen(false);
              setError(null);
            }} />
          </div>

          {/* Scalar Result (Dot Product, Abs, Angle) */}
          {calcResult?.kind === 'scalar' && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/50 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-lab-ink truncate">{lastExprLabel} =</span>
              <span className="text-sm font-bold text-lab-light shrink-0">
                {calcResult.formatted}
              </span>
            </div>
          )}

          {/* Vector Result (VctAns= column vector + optional 2D Rect/Polar dual view) */}
          {calcResult?.kind === 'vector' && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-lab-ink font-bold truncate">
                  VctAns= ({calcResult.dim}D)
                  <span className="ml-1 font-normal text-lab-muted">{lastExprLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStoMenuOpen((v) => !v)}
                  className="px-1.5 py-0.5 rounded text-[9px] bg-lab-deep/50 text-lab-soft border border-lab-border/50 hover:bg-lab-bar/50 cursor-pointer flex items-center gap-0.5 shrink-0"
                >
                  <Copy className="w-2.5 h-2.5" /> STO
                </button>
              </div>

              {stoMenuOpen && (
                <div className="flex items-center gap-1 bg-lab-deep/25 px-2 py-1 rounded border border-lab-border/40">
                  <span className="text-[9.5px] text-lab-soft">VctAns →</span>
                  {SLOTS.map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => copyVectorToSlot(calcResult.stored, dest)}
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-light border border-lab-accent/40 cursor-pointer font-bold"
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-stretch max-w-[200px] mx-auto">
                <div className="w-2 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-2 shrink-0" />
                <div className="flex-1 space-y-1">
                  {calcResult.formatted.map((val, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between px-2 py-0.5 rounded bg-lab-deep/50 border border-lab-deep/50 text-[11px]"
                    >
                      <span className="text-lab-ink">{compLabels[i]}</span>
                      <span className="text-lab-light font-semibold">{val}</span>
                    </div>
                  ))}
                </div>
                <div className="w-2 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-2 shrink-0" />
              </div>

              {calcResult.polar2D && (
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="px-2 py-1 rounded bg-lab-deep/40 border border-lab-border/40 text-lab-light truncate">
                    <span className="text-[8.5px] text-lab-ink mr-1 uppercase">Rect</span>
                    ({calcResult.formatted[0]}, {calcResult.formatted[1]})
                  </div>
                  <div className="px-2 py-1 rounded bg-lab-deep/30 border border-lab-border/40 text-lab-soft truncate">
                    <span className="text-[8.5px] text-lab-imag mr-1 uppercase">Polar</span>
                    {calcResult.polar2D.r} ∠ {calcResult.polar2D.theta}
                  </div>
                </div>
              )}

              <div className="text-[9px] text-lab-muted">
                Saved to VctAns · press +, −, ×, ÷, · to chain
              </div>
            </div>
          )}
          {calcResult && !error && <StepsDrawer {...derivation} mode={calculationMode}
            result={calcResult.kind === 'vector' ? JSON.stringify(calcResult.formatted) : calcResult.formatted} />}
        </div>
      )}
    </div>
  );
};
