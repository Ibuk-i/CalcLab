import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, History, Pencil, Trash2, Check, X, LineChart } from 'lucide-react';
import { exprToLatex, renderKatexHtml } from '../engine/latexConverter';
import type { AngleUnit, CalcMode, HistoryEntry, ResultDisplay } from '../engine/types';

export type DisplayFormat = 'DEC' | 'EXACT' | 'MIXED' | 'ENG';

interface LcdPanelProps {
  expression: string;
  cursorPos: number;
  livePreview: ResultDisplay | null;
  committedResult: ResultDisplay | null;
  angleUnit: AngleUnit;
  onToggleAngle: () => void;
  mode: CalcMode;
  shiftActive: boolean;
  alphaActive: boolean;
  displayFormat: DisplayFormat;
  history: HistoryEntry[];
  historyOpen: boolean;
  onToggleHistory: () => void;
  onSelectHistory: (expr: string) => void;
  onSelectResult?: (value: string) => void;
  onUpdateHistoryLabel: (id: string, label: string) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
  onOpenMenu: () => void;
  onFocusMainDisplay?: () => void;
  parameterHint?: string | null;
  onSendToGraph?: () => void;
  activeHistoryIndex?: number;
  children?: React.ReactNode; // Optional mode-specific panel inside LCD
}

const MODE_LABELS: Record<CalcMode, string> = {
  CALCULATE: 'CALC',
  COMPLEX: 'CMPLX',
  BASE_N: 'BASE-N',
  MATRIX: 'MATRIX',
  COMPLEX_MATRIX: 'CMPLX MAT',
  VECTOR: 'VECTOR',
  EQUATION: 'EQUATION',
  FORMULAS: 'FORMULAS',
  STATISTICS: 'STATISTICS',
  DISTRIBUTION: 'DISTRIBUTION',
  SPREADSHEET: 'SPREADSHEET',
  TABLE: 'TABLE',
  INEQUALITY: 'INEQUALITY',
  RATIO: 'RATIO',
  GRAPH: 'GRAPH',
  MATH_BOX: 'MATH BOX',
};

export const LcdPanel: React.FC<LcdPanelProps> = ({
  expression,
  cursorPos,
  livePreview,
  committedResult,
  angleUnit,
  onToggleAngle,
  mode,
  shiftActive,
  alphaActive,
  displayFormat,
  history,
  historyOpen,
  onToggleHistory,
  onSelectHistory,
  onSelectResult,
  onUpdateHistoryLabel,
  onDeleteHistory,
  onClearHistory,
  onOpenMenu,
  onFocusMainDisplay,
  parameterHint,
  onSendToGraph,
  activeHistoryIndex = -1,
  children,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const touchStartY = useRef<number | null>(null);

  const inputHtml = useMemo(() => {
    const latex = exprToLatex(expression, cursorPos);
    return renderKatexHtml(latex, false);
  }, [expression, cursorPos]);

  const activeResult = committedResult;

  const isComplexActive =
    mode === 'COMPLEX' ||
    mode === 'COMPLEX_MATRIX' ||
    Boolean(activeResult?.isComplex) ||
    Boolean(livePreview?.isComplex);

  const isUnitActive =
    Boolean(activeResult?.isUnit) ||
    Boolean(livePreview?.isUnit) ||
    /\b(?:p|n|u|m|k|M|G)?(?:V|A|ohm|F|H|Hz|W|S|Wb|T|s|m|g|N|J|Pa|C|K|rad|deg)\b/.test(expression);

  const startEditLabel = (entry: HistoryEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(entry.id);
    setLabelDraft(entry.label ?? '');
  };

  const saveLabel = (id: string, e: React.MouseEvent | React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onUpdateHistoryLabel(id, labelDraft.trim());
    setEditingId(null);
  };

  // Swipe gestures apply to the LCD surface, not to inputs, buttons, or the
  // scrollable history list (so scrolling history never dismisses the drawer).
  const isGestureTarget = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    return Boolean(el?.closest('input, textarea, button, form, [data-history-drawer]'));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = isGestureTarget(e.target) ? null : e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    if (dy > 35 && !historyOpen) {
      onToggleHistory();
    } else if (dy < -35 && historyOpen) {
      onToggleHistory();
    }
    touchStartY.current = null;
  };

  // Determine formatted primary latex for real numbers
  const formattedResultLatex = useMemo(() => {
    if (!activeResult || activeResult.isError) return activeResult?.primaryLatex ?? '';
    if (displayFormat === 'EXACT' && activeResult.exactLatex) return activeResult.exactLatex;
    if (displayFormat === 'MIXED' && activeResult.mixedLatex) return activeResult.mixedLatex;
    if (displayFormat === 'ENG' && activeResult.engLatex) return activeResult.engLatex;
    return activeResult.primaryLatex;
  }, [activeResult, displayFormat]);

  const isStatActive = mode === 'STATISTICS' || mode === 'DISTRIBUTION';

  return (
    <div
      className="relative flex flex-col rounded-xl bg-[#09120f] border border-emerald-950/80 shadow-[inset_0_2px_12px_rgba(0,0,0,0.85)] overflow-hidden"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top LCD Status Bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0e1b16] border-b border-emerald-900/40 text-[10px] font-mono tracking-wider select-none">
        <div className="flex items-center gap-1.5 flex-wrap">
          {shiftActive && (
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold leading-none">
              SHIFT
            </span>
          )}
          {alphaActive && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white font-bold leading-none">
              ALPHA
            </span>
          )}
          <button
            type="button"
            onClick={onToggleAngle}
            title="Toggle DEG / RAD"
            className={`px-1.5 py-0.5 rounded font-bold leading-none transition-colors cursor-pointer ${
              angleUnit === 'DEG'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
            }`}
          >
            {angleUnit}
          </button>
          <span
            className={`px-1.5 py-0.5 rounded font-semibold leading-none transition-opacity ${
              isComplexActive
                ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                : 'text-emerald-900/60'
            }`}
          >
            CMPLX
          </span>
          <span
            className={`px-1.5 py-0.5 rounded font-semibold leading-none transition-opacity ${
              isUnitActive
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                : 'text-emerald-900/60'
            }`}
          >
            UNIT
          </span>
          <span
            className={`px-1.5 py-0.5 rounded font-semibold leading-none transition-opacity ${
              isStatActive
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-emerald-900/60'
            }`}
          >
            STAT
          </span>
          {displayFormat !== 'DEC' && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold leading-none">
              {displayFormat}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMenu}
            className="px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300/90 hover:text-emerald-200 border border-emerald-800/40 font-semibold cursor-pointer"
          >
            {MODE_LABELS[mode]}
          </button>
          <button
            type="button"
            onClick={onToggleHistory}
            title={historyOpen ? 'Close history drawer' : 'Open history drawer (swipe down on LCD)'}
            className={`flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition-colors ${
              historyOpen
                ? 'bg-emerald-700/30 text-emerald-100 border-emerald-500/50'
                : 'bg-emerald-950/80 text-emerald-300/90 hover:text-emerald-100 border-emerald-800/40'
            }`}
          >
            <History className="w-3 h-3" />
            <span>{history.length}</span>
            {historyOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Collapsible Persistent History Drawer */}
      {historyOpen && (
        <div
          data-history-drawer
          className="max-h-56 overflow-y-auto bg-[#070f0c] border-b border-emerald-900/50 divide-y divide-emerald-950/70"
        >
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-emerald-400/80 bg-[#0b1612] sticky top-0 z-10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold tracking-wide uppercase">History</span>
              <span className="text-emerald-700 truncate">tap expression or result to paste</span>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                title="Clear all history"
                className="flex items-center gap-1 text-rose-400/80 hover:text-rose-300 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-emerald-700">
              No calculations yet. Your saved history will appear here.
            </div>
          ) : (
            history.map((item, idx) => {
              const pasteResult = onSelectResult ?? onSelectHistory;
              return (
                <div
                  key={item.id}
                  className={`group px-3 py-2 transition-colors ${
                    activeHistoryIndex === idx
                      ? 'bg-emerald-900/40'
                      : 'hover:bg-emerald-950/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {editingId === item.id ? (
                        <form
                          onSubmit={(e) => saveLabel(item.id, e)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={labelDraft}
                            onChange={(e) => setLabelDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.stopPropagation();
                                setEditingId(null);
                              }
                            }}
                            placeholder="Label (e.g. Z_th, I_load)"
                            maxLength={24}
                            autoFocus
                            className="px-1.5 py-0.5 text-[11px] bg-emerald-950 text-emerald-100 border border-emerald-600/60 rounded outline-none w-36"
                          />
                          <button
                            type="submit"
                            title="Save label"
                            className="p-0.5 text-emerald-400 hover:text-emerald-200 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(null);
                            }}
                            title="Cancel"
                            className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => startEditLabel(item, e)}
                          title="Add / edit label (e.g. Z_th, I_load)"
                          className="flex items-center gap-1 text-left cursor-pointer min-w-0"
                        >
                          {item.label ? (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 truncate max-w-[140px]">
                              {item.label}
                            </span>
                          ) : (
                            <span className="text-[10px] text-emerald-800 group-hover:text-emerald-500">
                              + label
                            </span>
                          )}
                          <Pencil className="w-3 h-3 text-emerald-600 group-hover:text-emerald-400 shrink-0" />
                        </button>
                      )}
                      <span className="text-[10px] text-emerald-700 font-mono shrink-0">
                        {item.angleUnit}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteHistory(item.id);
                      }}
                      className="opacity-40 group-hover:opacity-100 text-rose-400/80 hover:text-rose-300 p-0.5 cursor-pointer shrink-0"
                      title="Delete entry"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectHistory(item.expression)}
                      title="Paste expression into input"
                      className="text-xs font-mono text-emerald-200/90 truncate underline decoration-dotted decoration-emerald-800 hover:text-emerald-100 hover:decoration-emerald-400 cursor-pointer text-left"
                    >
                      {item.expression}
                    </button>
                    <button
                      type="button"
                      onClick={() => pasteResult(item.resultSummary)}
                      title="Paste result into input"
                      className="text-xs font-mono text-emerald-400 font-semibold shrink-0 underline decoration-dotted decoration-emerald-800 hover:text-emerald-200 hover:decoration-emerald-400 cursor-pointer"
                    >
                      = {item.resultSummary}
                    </button>
                  </div>
                  {(item.rectSummary || item.polarSummary) && (
                    <div className="mt-0.5 text-[10px] font-mono text-violet-300/80 flex justify-end gap-2 flex-wrap">
                      {item.rectSummary && (
                        <button
                          type="button"
                          onClick={() => pasteResult(item.rectSummary!)}
                          title="Paste rectangular result"
                          className="underline decoration-dotted decoration-violet-800 hover:text-violet-200 cursor-pointer"
                        >
                          {item.rectSummary}
                        </button>
                      )}
                      {item.polarSummary && (
                        <button
                          type="button"
                          onClick={() => pasteResult(item.polarSummary!)}
                          title="Paste polar result"
                          className="underline decoration-dotted decoration-violet-800 hover:text-violet-200 cursor-pointer"
                        >
                          {item.polarSummary}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Mode-specific embedded panel (Matrix, Complex Matrix, Base-N, Vector, Equation) */}
      {children ? (
        <div className="p-3">{children}</div>
      ) : (
        /* Standard / Complex Natural Textbook Display */
        <div
          className="px-3.5 pt-3 pb-3.5 flex flex-col justify-between min-h-[138px]"
          onClick={() => onFocusMainDisplay?.()}
        >
          {/* Natural Textbook Input Line */}
          <div className="min-h-[42px] flex items-center overflow-x-auto pb-1">
            <div
              className="katex-lcd text-emerald-100 text-lg sm:text-xl tracking-wide whitespace-nowrap"
              dangerouslySetInnerHTML={{ __html: inputHtml }}
            />
          </div>

          {/* Dimmed Live As-You-Type Preview (directly under the KaTeX input line) */}
          <div
            className="min-h-[24px] flex items-center justify-end text-xs font-mono"
            aria-live="polite"
          >
            {livePreview && !livePreview.isError && livePreview.primaryText ? (
              livePreview.isComplex && livePreview.rectText && livePreview.polarText ? (
                <div className="w-full grid grid-cols-2 gap-1.5 text-[11px]" title="Live preview (press = to commit)">
                  <span className="truncate text-emerald-400/60 px-1.5 py-0.5 rounded bg-emerald-950/20 border border-emerald-900/25">
                    <span className="text-emerald-700/80 mr-1">≈</span>{livePreview.rectText}
                  </span>
                  <span className="truncate text-right text-violet-300/60 px-1.5 py-0.5 rounded bg-violet-950/15 border border-violet-900/25">
                    {livePreview.polarText}
                  </span>
                </div>
              ) : livePreview.exactText ? (
                <div className="w-full grid grid-cols-2 gap-1.5 text-[11px]" title="Live preview (press = to commit)">
                  <span className="truncate text-amber-300/55 px-1.5 py-0.5 rounded bg-amber-950/10 border border-amber-900/25">
                    <span className="text-amber-700/80 mr-1">≈ exact</span>{livePreview.exactText}
                  </span>
                  <span className="truncate text-right text-emerald-400/60 px-1.5 py-0.5 rounded bg-emerald-950/20 border border-emerald-900/25">
                    <span className="text-emerald-700/80 mr-1">dec</span>{livePreview.primaryText}
                  </span>
                </div>
              ) : (
                <span className="text-emerald-400/60 truncate" title="Live preview (press = to commit)">
                  ≈ {livePreview.primaryText}
                </span>
              )
            ) : expression.trim() ? (
              <span className="text-emerald-900/60 text-[10px] tracking-wide select-none">…</span>
            ) : null}
          </div>

          {parameterHint && (
            <div className="text-[10px] font-mono text-teal-400/90 truncate">
              ↳ {parameterHint}
            </div>
          )}

          {onSendToGraph && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSendToGraph();
                }}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-500/40 text-sky-200 text-[10px] cursor-pointer"
                title="Plot this expression in Graph mode"
              >
                <LineChart className="w-3 h-3" /> Send to Graph
              </button>
            </div>
          )}

          {/* Committed Result Area */}
          <div className="mt-1.5 pt-2 border-t border-emerald-900/40 min-h-[44px] flex items-end justify-end">
            {activeResult ? (
              activeResult.isError ? (
                <div className="text-rose-400 font-mono text-base font-semibold">
                  {activeResult.errorMessage || 'Syntax ERROR'}
                </div>
              ) : activeResult.isComplex && activeResult.rectLatex && activeResult.polarLatex ? (
                /* Side-by-Side Rectangular + Polar Display */
                <div className="w-full grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-lg bg-emerald-950/40 border px-2.5 py-1.5 flex flex-col ${
                      activeResult.forcedComplexFormat === 'rect'
                        ? 'border-emerald-400/80 ring-1 ring-emerald-400/40'
                        : 'border-emerald-800/40'
                    }`}
                  >
                    <span className="text-[9px] font-mono uppercase tracking-wider text-emerald-500/90 flex items-center justify-between">
                      <span>Rectangular (a + bi)</span>
                      {activeResult.forcedComplexFormat === 'rect' && (
                        <span className="text-emerald-300 font-bold">▸</span>
                      )}
                    </span>
                    <div
                      className="mt-0.5 text-emerald-100 text-sm sm:text-base font-semibold overflow-x-auto whitespace-nowrap"
                      dangerouslySetInnerHTML={{
                        __html: renderKatexHtml(activeResult.rectLatex, false),
                      }}
                    />
                  </div>
                  <div
                    className={`rounded-lg bg-violet-950/30 border px-2.5 py-1.5 flex flex-col ${
                      activeResult.forcedComplexFormat === 'polar'
                        ? 'border-violet-400/80 ring-1 ring-violet-400/40'
                        : 'border-violet-700/40'
                    }`}
                  >
                    <span className="text-[9px] font-mono uppercase tracking-wider text-violet-400/90 flex items-center justify-between">
                      <span>
                        Polar (r ∠ θ{angleUnit === 'DEG' ? '°' : ' rad'})
                      </span>
                      {activeResult.forcedComplexFormat === 'polar' && (
                        <span className="text-violet-300 font-bold">▸</span>
                      )}
                    </span>
                    <div
                      className="mt-0.5 text-violet-100 text-sm sm:text-base font-semibold overflow-x-auto whitespace-nowrap"
                      dangerouslySetInnerHTML={{
                        __html: renderKatexHtml(activeResult.polarLatex, false),
                      }}
                    />
                  </div>
                </div>
              ) : activeResult.exactLatex ? (
                /* Exact + Decimal Together for Fractions / Surds */
                <div className="w-full space-y-1">
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                    <span className="truncate text-amber-300/85 px-1.5 py-0.5 rounded bg-amber-950/20 border border-amber-900/40">
                      EXACT: {activeResult.exactText}
                      {activeResult.mixedText ? ` (${activeResult.mixedText})` : ''}
                    </span>
                    <span className="truncate text-right text-emerald-400/80 px-1.5 py-0.5 rounded bg-emerald-950/35 border border-emerald-900/40">
                      DEC: {activeResult.primaryText}
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <div
                      className={`text-xl sm:text-2xl font-semibold overflow-x-auto whitespace-nowrap ${
                        displayFormat === 'EXACT' || displayFormat === 'MIXED'
                          ? 'text-amber-200'
                          : 'text-emerald-200'
                      }`}
                      dangerouslySetInnerHTML={{
                        __html: renderKatexHtml(formattedResultLatex, false),
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="text-emerald-200 text-xl sm:text-2xl font-semibold overflow-x-auto whitespace-nowrap"
                  dangerouslySetInnerHTML={{
                    __html: renderKatexHtml(formattedResultLatex, false),
                  }}
                />
              )
            ) : (
              <button
                type="button"
                onClick={onToggleHistory}
                title="Open History drawer (or swipe down on LCD)"
                className="text-xs font-mono text-emerald-800/80 hover:text-emerald-500 cursor-pointer select-none"
              >
                Ready · Swipe down or tap for History
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
