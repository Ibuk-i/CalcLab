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
  Array.from({ length: dim }, (_, i) => prev[i] ?? '0');

// Exact example vectors from Casio fx-991EX User's Guide p.29
function getDefaultBank(): VectorBank {
  return {
    VctA: { dim: 2, cells: ['1', '2'] },
    VctB: { dim: 2, cells: ['3', '4'] },
    VctC: { dim: 3, cells: ['2', '-1', '2'] },
    VctD: { dim: 3, cells: ['1', '0', '0'] },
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
  const [expr, setExpr] = useState<string>('VctA · VctB');
  const [lastExprLabel, setLastExprLabel] = useState<string>('');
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
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-emerald-900/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openDefineWizard}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'DEFINE'
                ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60'
                : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
            }`}
          >
            Define
          </button>
          <button
            type="button"
            onClick={openEditPicker}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'EDIT_PICK' || view === 'EDIT'
                ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60'
                : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => openCalcScreen(true)}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'CALC'
                ? 'bg-sky-500/25 text-sky-100 border-sky-400/60'
                : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
            }`}
          >
            <Calculator className="w-2.5 h-2.5" />
            Calc
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenOptn?.()}
          className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-teal-950/70 text-teal-300 border border-teal-700/50 hover:bg-teal-900/60 cursor-pointer"
        >
          OPTN
        </button>
      </div>

      {/* ========================= VIEW: DEFINE WIZARD ========================= */}
      {view === 'DEFINE' && (
        <div className="space-y-2.5 bg-[#07100c] p-2.5 rounded-lg border border-emerald-800/50">
          {!defineSlot ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                  <MoveUpRight className="w-3.5 h-3.5 text-emerald-400" />
                  Define Vector
                </span>
                <span className="text-[9.5px] text-emerald-600">2D / 3D</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SLOTS.map((slot, idx) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setDefineSlot(slot)}
                    className="flex items-center justify-between px-2.5 py-2 rounded bg-[#0d1914] hover:bg-emerald-900/40 border border-emerald-800/60 text-emerald-100 cursor-pointer active:scale-95"
                  >
                    <span>
                      <span className="text-emerald-500 mr-1.5">{idx + 1}:</span>
                      <span className="font-bold">{slot}</span>
                    </span>
                    <span className="text-[10px] text-emerald-400/80">
                      {bank[slot].dim}D
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-emerald-300">
                  {defineSlot}: Dimension?
                </span>
                <button
                  type="button"
                  onClick={() => setDefineSlot(null)}
                  className="text-[10px] text-emerald-500 hover:text-emerald-200 flex items-center gap-0.5 cursor-pointer"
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
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100'
                        : 'bg-[#0d1914] border-emerald-800/60 text-emerald-300 hover:bg-emerald-900/40'
                    }`}
                  >
                    {d}: {d} Dimensions
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-emerald-900/40 text-[9.5px] text-emerald-600">
            <span>{vctAns ? `VctAns: ${vctAns.dim}D` : 'VctAns: empty'}</span>
            <button
              type="button"
              onClick={() => openCalcScreen(true)}
              className="text-sky-400 hover:text-sky-200 font-semibold cursor-pointer"
            >
              AC → Calculation Screen
            </button>
          </div>
        </div>
      )}

      {/* ========================= VIEW: EDIT PICKER ========================= */}
      {view === 'EDIT_PICK' && (
        <div className="space-y-2 bg-[#07100c] p-2.5 rounded-lg border border-emerald-800/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-emerald-400" />
              Edit Vector
            </span>
            <span className="text-[9.5px] text-emerald-600">Pick slot</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SLOTS.map((slot, idx) => (
              <button
                key={slot}
                type="button"
                onClick={() => openEditor(slot)}
                className="flex items-center justify-between px-2.5 py-2 rounded bg-[#0d1914] hover:bg-emerald-900/40 border border-emerald-800/60 text-emerald-100 cursor-pointer active:scale-95"
              >
                <span>
                  <span className="text-emerald-500 mr-1.5">{idx + 1}:</span>
                  <span className="font-bold">{slot}</span>
                </span>
                <span className="text-[10px] text-emerald-400/80">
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
                      ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60'
                      : 'bg-emerald-950/60 text-emerald-500 border-emerald-900/50 hover:text-emerald-200'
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
                      ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/60 font-bold'
                      : 'bg-emerald-950/70 text-emerald-500 border-emerald-900/60'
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
                    ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                    : 'bg-emerald-950/70 text-amber-300/90 border-emerald-900/60'
                }`}
              >
                <Copy className="w-2.5 h-2.5" /> STO
              </button>
              <button
                type="button"
                onClick={clearToZero}
                title="Clear to zeros"
                className="px-1.5 py-0.5 rounded text-[9.5px] bg-emerald-950/70 text-rose-400 border border-emerald-900/60 hover:text-rose-200 cursor-pointer"
              >
                0
              </button>
            </div>
          </div>

          {stoMenuOpen && (
            <div className="flex items-center gap-1 bg-amber-950/25 px-2 py-1 rounded border border-amber-600/40">
              <span className="text-[9.5px] text-amber-300">Copy {activeSlot} →</span>
              {SLOTS.map((dest) => (
                <button
                  key={dest}
                  type="button"
                  onClick={() => copyVectorToSlot(current, dest)}
                  className="px-1.5 py-0.5 rounded text-[9.5px] bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 border border-amber-500/40 cursor-pointer font-bold"
                >
                  {dest}
                </button>
              ))}
            </div>
          )}

          {/* Vertical Bracketed Column Vector (matching fx-991EX p.28) */}
          <div className="bg-[#07100c] p-2.5 rounded-lg border border-emerald-800/50">
            <div className="text-[10px] text-emerald-500 mb-1">
              {activeSlot}= ({current.dim}D column vector)
            </div>
            <div className="flex items-stretch max-w-[240px] mx-auto">
              <div className="w-2 border-l-2 border-t-2 border-b-2 border-emerald-500/70 rounded-l-sm mr-2 shrink-0" />
              <div className="flex-1 space-y-1">
                {Array.from({ length: current.dim }).map((_, i) => (
                  <div key={`${activeSlot}-${i}`} className="flex items-center gap-2">
                    <span className="w-4 text-[10px] text-emerald-500 text-right">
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
                      className="flex-1 min-w-0 px-2 py-1 text-center text-xs rounded bg-[#0c1813] border border-emerald-800/60 text-emerald-100 outline-none focus:border-emerald-400"
                    />
                  </div>
                ))}
              </div>
              <div className="w-2 border-r-2 border-t-2 border-b-2 border-emerald-500/70 rounded-r-sm ml-2 shrink-0" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCalcScreen(true)}
            className="w-full py-1.5 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 text-sky-100 font-bold text-[10.5px] cursor-pointer"
          >
            AC → Switch to Vector Calculation Screen
          </button>
        </div>
      )}

      {/* ========================= VIEW: CALCULATION SCREEN ========================= */}
      {view === 'CALC' && (
        <div className="space-y-2">
          <div className="bg-[#07100c] p-2 rounded-lg border border-emerald-800/60 space-y-1.5">
            <div className="flex items-center justify-between text-[9.5px] text-emerald-500">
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
                  setShowingVctAnsScreen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    evaluateCalc();
                  }
                }}
                placeholder="e.g. VctA · VctB, VctA × VctB, Angle(VctA,VctB)"
                className="flex-1 min-w-0 px-2 py-1.5 rounded bg-[#0c1914] border border-emerald-700/60 text-emerald-100 text-xs font-mono outline-none focus:border-emerald-400"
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
                  className="p-1.5 rounded bg-emerald-950/70 hover:bg-rose-950/60 text-rose-400 border border-emerald-900/60 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={evaluateCalc}
                title="Evaluate (=)"
                className="px-2.5 py-1.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer flex items-center gap-1 shrink-0"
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
                className="px-1.5 py-0.5 rounded bg-emerald-900/45 hover:bg-emerald-800/60 text-emerald-200 border border-emerald-700/45 text-[10px] cursor-pointer"
              >
                {slot}
              </button>
            ))}
            <button
              type="button"
              onClick={() => insertCalcToken('VctAns')}
              className="px-1.5 py-0.5 rounded bg-sky-900/40 hover:bg-sky-800/60 text-sky-200 border border-sky-700/45 text-[10px] cursor-pointer"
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
                className="px-1.5 py-0.5 rounded bg-[#11221b] hover:bg-emerald-800/50 text-teal-200 border border-emerald-800/55 text-[10px] cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="px-2 py-1.5 rounded bg-rose-950/35 border border-rose-700/50 text-rose-300 text-[10.5px]">
              {error}
            </div>
          )}

          {/* Scalar Result (Dot Product, Abs, Angle) */}
          {calcResult?.kind === 'scalar' && (
            <div className="p-2 rounded bg-[#07100c] border border-emerald-800/50 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-emerald-500 truncate">{lastExprLabel} =</span>
              <span className="text-sm font-bold text-emerald-100 shrink-0">
                {calcResult.formatted}
              </span>
            </div>
          )}

          {/* Vector Result (VctAns= column vector + optional 2D Rect/Polar dual view) */}
          {calcResult?.kind === 'vector' && (
            <div className="p-2 rounded bg-[#07100c] border border-emerald-700/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-emerald-400 font-bold truncate">
                  VctAns= ({calcResult.dim}D)
                  <span className="ml-1 font-normal text-emerald-600">{lastExprLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStoMenuOpen((v) => !v)}
                  className="px-1.5 py-0.5 rounded text-[9px] bg-amber-950/50 text-amber-300 border border-amber-700/50 hover:bg-amber-900/50 cursor-pointer flex items-center gap-0.5 shrink-0"
                >
                  <Copy className="w-2.5 h-2.5" /> STO
                </button>
              </div>

              {stoMenuOpen && (
                <div className="flex items-center gap-1 bg-amber-950/25 px-2 py-1 rounded border border-amber-600/40">
                  <span className="text-[9.5px] text-amber-300">VctAns →</span>
                  {SLOTS.map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => copyVectorToSlot(calcResult.stored, dest)}
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 border border-amber-500/40 cursor-pointer font-bold"
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-stretch max-w-[200px] mx-auto">
                <div className="w-2 border-l-2 border-t-2 border-b-2 border-emerald-400/70 rounded-l-sm mr-2 shrink-0" />
                <div className="flex-1 space-y-1">
                  {calcResult.formatted.map((val, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-900/50 text-[11px]"
                    >
                      <span className="text-emerald-500">{compLabels[i]}</span>
                      <span className="text-emerald-100 font-semibold">{val}</span>
                    </div>
                  ))}
                </div>
                <div className="w-2 border-r-2 border-t-2 border-b-2 border-emerald-400/70 rounded-r-sm ml-2 shrink-0" />
              </div>

              {calcResult.polar2D && (
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="px-2 py-1 rounded bg-emerald-950/40 border border-emerald-800/40 text-emerald-100 truncate">
                    <span className="text-[8.5px] text-emerald-500 mr-1 uppercase">Rect</span>
                    ({calcResult.formatted[0]}, {calcResult.formatted[1]})
                  </div>
                  <div className="px-2 py-1 rounded bg-violet-950/30 border border-violet-700/40 text-violet-200 truncate">
                    <span className="text-[8.5px] text-violet-400 mr-1 uppercase">Polar</span>
                    {calcResult.polar2D.r} ∠ {calcResult.polar2D.theta}
                  </div>
                </div>
              )}

              <div className="text-[9px] text-emerald-600/90">
                Saved to VctAns · press +, −, ×, ÷, · to chain
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
