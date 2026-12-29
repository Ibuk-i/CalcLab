import type { Scan } from '../lib/scan';
import { dmsLatex, factorLatex } from '../engine/resultFormats';
import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, History, Pencil, Trash2, Check, X, LineChart } from 'lucide-react';
import { exprToLatex, renderKatexHtml } from '../engine/latexConverter';
import { MiniGraph } from './MiniGraph';
import { StepsDrawer, FixPill } from './StepsDrawer';
import { PhasorToggle } from './PhasorDiagram';
import { ImageInput } from './ImageInput';
import { math } from '../engine/mathEngine';
import { angleHint } from '../lib/calculationHints';
import type { AngleUnit, CalcMode, CustomFormula, HistoryEntry, ResultDisplay, VariableScope } from '../engine/types';

export type DisplayFormat = 'DEC' | 'EXACT' | 'MIXED' | 'ENG' | 'DMS' | 'FACT';

interface LcdPanelProps {
  editor: string;
  expression: string;
  cursorPos: number;
  livePreview: ResultDisplay | null;
  committedResult: ResultDisplay | null;
  angleUnit: AngleUnit;
  onToggleAngle: () => void;
  onFix: (fixed: string) => void;
  mode: CalcMode;
  shiftActive: boolean;
  alphaActive: boolean;
  displayFormat: DisplayFormat;
  history: HistoryEntry[];
  historyOpen: boolean;
  onToggleHistory: () => void;
  onScan: (scan: Scan) => void;
  onSelectHistory: (expr: string) => void;
  onSelectResult?: (value: string) => void;
  onUpdateHistoryLabel: (id: string, label: string) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
  onOpenMenu: () => void;
  onFocusMainDisplay?: () => void;
  onMoveCursor?: (pos: number) => void;
  parameterHint?: string | null;
  onSendToGraph?: () => void;
  scope?: VariableScope;
  formulas?: CustomFormula[];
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
  editor,
  expression,
  cursorPos,
  livePreview,
  committedResult,
  angleUnit,
  onToggleAngle,
  onFix,
  mode,
  shiftActive,
  alphaActive,
  displayFormat,
  history,
  historyOpen,
  onToggleHistory,
  onScan,
  onSelectHistory,
  onSelectResult,
  onUpdateHistoryLabel,
  onDeleteHistory,
  onClearHistory,
  onOpenMenu,
  onFocusMainDisplay,
  onMoveCursor,
  parameterHint,
  onSendToGraph,
  scope = {},
  formulas = [],
  activeHistoryIndex = -1,
  children,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const touchStartY = useRef<number | null>(null);
  const touchMovedRef = useRef(false);

  const inputHtml = useMemo(() => {
    const latex = exprToLatex(editor, cursorPos);
    return renderKatexHtml(latex, false);
  }, [editor, cursorPos]);

  const activeResult = committedResult;
  const value = activeResult?.rawValue;
  const phasor = mode !== 'COMPLEX' || activeResult?.isError || activeResult?.isUnit ? null
    : math.isComplex(value) ? { real: value.re, imag: value.im }
    : typeof value === 'number' ? { real: value, imag: 0 } : null;
  const suggestedAngle = !children && angleHint(expression, angleUnit);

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
    return Boolean(
      el?.closest('input, textarea, button, form, [data-history-drawer], [data-mode-panel]')
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchMovedRef.current = false;
    touchStartY.current = isGestureTarget(e.target) ? null : e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    if (Math.abs(dy) > 35) touchMovedRef.current = true;
    if (dy > 35 && !historyOpen) {
      onToggleHistory();
    } else if (dy < -35 && historyOpen) {
      onToggleHistory();
    }
    touchStartY.current = null;
  };

  /** Map a tap on the LCD expression to the nearest character boundary. */
  const handleExpressionClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (touchMovedRef.current) {
      touchMovedRef.current = false;
      return;
    }
    onFocusMainDisplay?.();
    if (!onMoveCursor) return;
    const posEl =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>('[data-pos]')
        : null;
    if (!posEl || !e.currentTarget.contains(posEl)) {
      onMoveCursor(editor.length);
      return;
    }
    const start = Number(posEl.dataset.pos);
    const len = Number(posEl.dataset.len ?? 0);
    if (!Number.isFinite(start)) {
      onMoveCursor(editor.length);
      return;
    }
    const rect = posEl.getBoundingClientRect();
    const after = len > 0 && e.clientX > rect.left + rect.width / 2;
    onMoveCursor(Math.min(editor.length, Math.max(0, start + (after ? len : 0))));
  };

  // Determine formatted primary latex for real numbers
  const formattedResultLatex = useMemo(() => {
    if (!activeResult || activeResult.isError) return activeResult?.primaryLatex ?? '';
    if (typeof activeResult.rawValue === 'number') {
      if (displayFormat === 'FACT') return factorLatex(activeResult.rawValue) ?? '\\text{Use an integer from 2 to 9,999,999,999}';
      if (displayFormat === 'DMS') return dmsLatex(activeResult.rawValue) ?? '\\text{Angle out of range}';
    }
    if (displayFormat === 'EXACT' && activeResult.exactLatex) return activeResult.exactLatex;
    if (displayFormat === 'MIXED' && activeResult.mixedLatex) return activeResult.mixedLatex;
    if (displayFormat === 'ENG' && activeResult.engLatex) return activeResult.engLatex;
    return activeResult.primaryLatex;
  }, [activeResult, displayFormat]);

  const isStatActive = mode === 'STATISTICS' || mode === 'DISTRIBUTION';

  return (
    <div
      className="relative flex flex-col rounded-xl bg-lab-screen border border-lab-border/70 shadow-[inset_0_2px_12px_var(--cl-shell-shadow)] overflow-hidden"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top LCD Status Bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-lab-bar border-b border-lab-border/50 text-[10px] font-mono tracking-wider select-none">
        <div className="flex items-center gap-1.5 flex-wrap">
          {shiftActive && (
            <span className="px-1.5 py-0.5 rounded bg-lab-accent text-lab-dark-text font-bold leading-none">
              SHIFT
            </span>
          )}
          {alphaActive && (
            <span className="px-1.5 py-0.5 rounded bg-lab-alpha text-lab-dark-text font-bold leading-none">
              ALPHA
            </span>
          )}
          <button
            type="button"
            onClick={onToggleAngle}
            title="Toggle DEG / RAD"
            className={`px-1.5 py-0.5 rounded font-bold leading-none transition-colors cursor-pointer ${
              angleUnit === 'DEG'
                ? 'bg-lab-action/60 text-lab-ink border border-lab-ink/70'
                : 'bg-lab-base/20 text-lab-base border border-lab-base/70'
            }`}
          >
            {angleUnit}
          </button>
          <span
            className={`cl-status-indicator px-1.5 py-0.5 rounded font-semibold leading-none ${
              isComplexActive ? 'cl-status-indicator--cmplx' : ''
            }`}
          >
            CMPLX
          </span>
          <span
            className={`cl-status-indicator px-1.5 py-0.5 rounded font-semibold leading-none ${
              isUnitActive ? 'cl-status-indicator--unit' : ''
            }`}
          >
            UNIT
          </span>
          <span
            className={`cl-status-indicator px-1.5 py-0.5 rounded font-semibold leading-none ${
              isStatActive ? 'cl-status-indicator--stat' : ''
            }`}
          >
            STAT
          </span>
          {displayFormat !== 'DEC' && (
            <span className="cl-status-indicator cl-status-indicator--stat px-1.5 py-0.5 rounded font-semibold leading-none">
              {displayFormat}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMenu}
            className="px-2 py-0.5 rounded bg-lab-deep/80 text-lab-soft hover:text-lab-soft border border-lab-border/40 font-semibold cursor-pointer"
          >
            {MODE_LABELS[mode]}
          </button>
          <button
            type="button"
            onClick={onToggleHistory}
            title={historyOpen ? 'Close history drawer' : 'Open history drawer (swipe down on LCD)'}
            className={`flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition-colors ${
              historyOpen
                ? 'bg-lab-action/30 text-lab-light border-lab-ink/50'
                : 'bg-lab-deep/80 text-lab-soft hover:text-lab-light border-lab-border/40'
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
          className="max-h-56 overflow-y-auto bg-lab-deep border-b border-lab-deep/50 divide-y divide-lab-deep/70"
        >
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-lab-ink bg-lab-bar sticky top-0 z-10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold tracking-wide uppercase">History</span>
              <span className="text-lab-muted truncate">tap expression or result to paste</span>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                title="Clear all history"
                className="flex items-center gap-1 text-lab-alpha hover:text-lab-soft cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-lab-muted">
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
                      ? 'bg-lab-bar/40'
                      : 'hover:bg-lab-deep/35'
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
                            className="px-1.5 py-0.5 text-[11px] bg-lab-deep text-lab-light border border-lab-border/60 rounded outline-none w-36"
                          />
                          <button
                            type="submit"
                            title="Save label"
                            className="p-0.5 text-lab-ink hover:text-lab-soft cursor-pointer"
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
                            className="p-0.5 text-lab-muted hover:text-lab-soft cursor-pointer"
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
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-lab-accent/15 text-lab-soft border border-lab-accent/30 truncate max-w-[140px]">
                              {item.label}
                            </span>
                          ) : (
                            <span className="text-[10px] text-lab-muted group-hover:text-lab-ink">
                              + label
                            </span>
                          )}
                          <Pencil className="w-3 h-3 text-lab-muted group-hover:text-lab-ink shrink-0" />
                        </button>
                      )}
                      <span className="text-[10px] text-lab-muted font-mono shrink-0">
                        {item.angleUnit}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteHistory(item.id);
                      }}
                      className="opacity-75 group-hover:opacity-100 text-lab-alpha hover:text-lab-soft p-0.5 cursor-pointer shrink-0"
                      title="Delete entry"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectHistory(item.editor ?? item.expression)}
                      title="Paste expression into input"
                      className="text-xs font-mono text-lab-soft truncate underline decoration-dotted decoration-lab-border hover:text-lab-light hover:decoration-lab-ink cursor-pointer text-left"
                    >
                      {item.expression}
                    </button>
                    <button
                      type="button"
                      onClick={() => pasteResult(item.resultSummary)}
                      title="Paste result into input"
                      className="text-xs font-mono text-lab-ink font-semibold shrink-0 underline decoration-dotted decoration-lab-border hover:text-lab-soft hover:decoration-lab-ink cursor-pointer"
                    >
                      = {item.resultSummary}
                    </button>
                  </div>
                  {(item.rectSummary || item.polarSummary) && (
                    <div className="mt-0.5 text-[10px] font-mono text-lab-soft flex justify-end gap-2 flex-wrap">
                      {item.rectSummary && (
                        <button
                          type="button"
                          onClick={() => pasteResult(item.rectSummary!)}
                          title="Paste rectangular result"
                          className="underline decoration-dotted decoration-lab-border hover:text-lab-soft cursor-pointer"
                        >
                          {item.rectSummary}
                        </button>
                      )}
                      {item.polarSummary && (
                        <button
                          type="button"
                          onClick={() => pasteResult(item.polarSummary!)}
                          title="Paste polar result"
                          className="underline decoration-dotted decoration-lab-border hover:text-lab-soft cursor-pointer"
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
        <div data-mode-panel className="p-3">{children}</div>
      ) : (
        /* Standard / Complex Natural Textbook Display */
        <div
          className="relative px-3.5 pt-3 pb-3.5 flex flex-col justify-between min-h-[138px]"
          onClick={() => onFocusMainDisplay?.()}
        >
          <MiniGraph
            expression={expression}
            angleUnit={angleUnit}
            scope={scope}
            formulas={formulas}
            enabled={!children}
          />

          <div className="cl-lcd-content relative flex flex-col justify-between flex-1">
          {/* Natural Textbook Input Line — tap anywhere to move the cursor */}
          <div className="flex items-center flex-wrap gap-x-1">
          <div
            className="cl-lcd-input-line flex-1 min-w-0 min-h-[42px] flex items-center overflow-x-auto pb-1 cursor-text"
            onClick={handleExpressionClick}
            title="Tap to move the cursor"
          >
            <div
              className="katex-lcd text-lab-light text-lg sm:text-xl tracking-wide whitespace-nowrap"
              dangerouslySetInnerHTML={{ __html: inputHtml }}
            />
          </div>
          {mode === 'CALCULATE' && <ImageInput expression={expression} onInsert={onSelectHistory} onScan={onScan} />}
          </div>

          {/* Dimmed Live As-You-Type Preview (directly under the KaTeX input line) */}
          <div
            className="min-h-[24px] flex items-center justify-end text-xs font-mono"
            aria-live="polite"
          >
            {livePreview && !livePreview.isError && livePreview.primaryText ? (
              livePreview.isComplex && livePreview.rectText && livePreview.polarText ? (
                <div className="w-full grid grid-cols-2 gap-1.5 text-[11px]" title="Live preview (press = to commit)">
                  <span className="truncate text-lab-ink px-1.5 py-0.5 rounded bg-lab-deep/20 border border-lab-deep/25">
                    <span className="text-lab-muted mr-1">≈</span>{livePreview.rectText}
                  </span>
                  <span className="truncate text-right text-lab-soft px-1.5 py-0.5 rounded bg-lab-deep/15 border border-lab-border/25">
                    {livePreview.polarText}
                  </span>
                </div>
              ) : livePreview.exactText ? (
                <div className="w-full grid grid-cols-2 gap-1.5 text-[11px]" title="Live preview (press = to commit)">
                  <span className="truncate text-lab-soft px-1.5 py-0.5 rounded bg-lab-deep/10 border border-lab-border/25">
                    <span className="text-lab-muted mr-1">≈ exact</span>{livePreview.exactText}
                  </span>
                  <span className="truncate text-right text-lab-ink px-1.5 py-0.5 rounded bg-lab-deep/20 border border-lab-deep/25">
                    <span className="text-lab-muted mr-1">dec</span>{livePreview.primaryText}
                  </span>
                </div>
              ) : (
                <span className="text-lab-ink truncate" title="Live preview (press = to commit)">
                  ≈ {livePreview.primaryText}
                </span>
              )
            ) : expression.trim() ? (
              <span className="text-lab-muted text-[10px] tracking-wide select-none">…</span>
            ) : null}
          </div>

          {parameterHint && (
            <div className="text-[10px] font-mono text-lab-ink truncate">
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
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-lab-base/20 hover:bg-lab-base/35 border border-lab-base/40 text-lab-soft text-[10px] cursor-pointer"
                title="Plot this expression in Graph mode"
              >
                <LineChart className="w-3 h-3" /> Send to Graph
              </button>
            </div>
          )}

          {suggestedAngle && (
            <button type="button" onClick={onToggleAngle}
              className="self-end mt-1 px-2 py-1 rounded-full border border-lab-base/40 bg-lab-base/10 text-lab-base text-[11px] cursor-pointer">
              Switch to {suggestedAngle}?
            </button>
          )}
          {/* Committed Result Area */}
          <div className="mt-1.5 pt-2 border-t border-lab-deep/40 min-h-[44px] flex flex-wrap gap-1 items-end justify-end">
            {activeResult ? (
              activeResult.isError ? (
                <div className="text-lab-alpha font-mono text-base font-semibold">
                  {activeResult.errorMessage || 'Syntax ERROR'}
                </div>
              ) : activeResult.isComplex && activeResult.rectLatex && activeResult.polarLatex ? (
                /* Side-by-Side Rectangular + Polar Display */
                <div className="w-full grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-lg bg-lab-deep/40 border px-2.5 py-1.5 flex flex-col ${
                      activeResult.forcedComplexFormat === 'rect'
                        ? 'border-lab-ink/80 ring-1 ring-lab-ink/40'
                        : 'border-lab-border/40'
                    }`}
                  >
                    <span className="text-[9px] font-mono uppercase tracking-wider text-lab-ink flex items-center justify-between">
                      <span>Rectangular (a + bi)</span>
                      {activeResult.forcedComplexFormat === 'rect' && (
                        <span className="text-lab-soft font-bold">▸</span>
                      )}
                    </span>
                    <div
                      className="mt-0.5 text-lab-light text-sm sm:text-base font-semibold overflow-x-auto whitespace-nowrap"
                      dangerouslySetInnerHTML={{
                        __html: renderKatexHtml(activeResult.rectLatex, false),
                      }}
                    />
                  </div>
                  <div
                    className={`rounded-lg bg-lab-deep/30 border px-2.5 py-1.5 flex flex-col ${
                      activeResult.forcedComplexFormat === 'polar'
                        ? 'border-lab-imag/80 ring-1 ring-lab-imag/40'
                        : 'border-lab-border/40'
                    }`}
                  >
                    <span className="text-[9px] font-mono uppercase tracking-wider text-lab-imag flex items-center justify-between">
                      <span>
                        Polar (r ∠ θ{angleUnit === 'DEG' ? '°' : ' rad'})
                      </span>
                      {activeResult.forcedComplexFormat === 'polar' && (
                        <span className="text-lab-soft font-bold">▸</span>
                      )}
                    </span>
                    <div
                      className="mt-0.5 text-lab-light text-sm sm:text-base font-semibold overflow-x-auto whitespace-nowrap"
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
                    <span className="truncate text-lab-soft px-1.5 py-0.5 rounded bg-lab-deep/20 border border-lab-border/40">
                      EXACT: {activeResult.exactText}
                      {activeResult.mixedText ? ` (${activeResult.mixedText})` : ''}
                    </span>
                    <span className="truncate text-right text-lab-ink px-1.5 py-0.5 rounded bg-lab-deep/35 border border-lab-deep/40">
                      DEC: {activeResult.primaryText}
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <div
                      className={`text-xl sm:text-2xl font-semibold overflow-x-auto whitespace-nowrap ${
                        displayFormat === 'EXACT' || displayFormat === 'MIXED'
                          ? 'text-lab-accent'
                          : 'text-lab-soft'
                      }`}
                      dangerouslySetInnerHTML={{
                        __html: renderKatexHtml(formattedResultLatex, false),
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="text-lab-soft text-xl sm:text-2xl font-semibold overflow-x-auto whitespace-nowrap"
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
                className="cl-ready-line text-xs font-mono cursor-pointer select-none"
              >
                Ready · Swipe down or tap for History
              </button>
            )}
            <FixPill expression={expression} mode={mode+' '+angleUnit}
              error={activeResult?.isError ? activeResult.errorMessage || 'Syntax ERROR' : null} onApply={onFix} />
          </div>
          {phasor && (
            <PhasorToggle button="Phasor" title="Complex result"
              phasors={[{ label: 'z', ...phasor }]} />
          )}
          {activeResult && !activeResult.isError && activeResult.primaryText && (
            <StepsDrawer expression={expression} mode={mode} angleUnit={angleUnit}
              result={activeResult.primaryText}
              resultLatex={formattedResultLatex}
              componentValue={mode === 'CALCULATE' && !activeResult.isComplex && !activeResult.coordinates &&
                typeof value === 'number' ? value : undefined}
              decimal={!activeResult.exactLatex && !activeResult.coordinates &&
                typeof activeResult.rawValue === 'number' && !Number.isInteger(activeResult.rawValue)
                ? String(activeResult.rawValue) : undefined} />
          )}
          </div>
        </div>
      )}
    </div>
  );
};
