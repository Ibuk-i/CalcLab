import type { Scan } from './lib/scan';
import { addFraction, arithmetic, erase, vertical } from './engine/fractionEditor';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AiSettingsButton } from './components/AiSettingsModal';
import { ManualButton } from './components/ManualButton';
import { InstallButton } from './components/InstallButton';
import { OpenAiSettings } from './lib/aiSettingsContext';
import { safeScalarExpression } from './lib/calculationHints';
import { ConstOverlay } from './components/ConstOverlay';
import { ConvOverlay } from './components/ConvOverlay';
import { Keypad } from './components/Keypad';
import { LcdPanel, type DisplayFormat } from './components/LcdPanel';
import { MenuOverlay } from './components/MenuOverlay';
import { OptnOverlay } from './components/OptnOverlay';
import { SolveCalcBar } from './components/SolveCalcBar';
import { UnitChipBar } from './components/UnitChipBar';
import { VariableInspector } from './components/VariableInspector';
import { BaseNPanel } from './modes/BaseNMode';
import { EquationPanel, InequalityPanel, RatioPanel } from './modes/EquationIneqMode';
import { FormulasPanel } from './modes/FormulasMode';
import { GraphPanel } from './modes/GraphMode';
import { MathBoxPanel } from './modes/MathBoxMode';
import { MatrixPanel } from './modes/MatrixMode';
import { SpreadsheetPanel } from './modes/SpreadsheetMode';
import { DistributionPanel, StatisticsPanel } from './modes/StatsDistMode';
import { TablePanel } from './modes/TableMode';
import { VectorPanel } from './modes/VectorMode';
import { getFormulaHint, loadFormulas, saveFormulas } from './engine/formulas';
import { deserializeScope, detectExpressionVariables, evaluateExpression, serializeScope } from './engine/mathEngine';
import type { ModeBridgeHandlers } from './engine/matrixVectorEngine';
import type { AngleUnit, CalcMode, CustomFormula, HistoryEntry, ResultDisplay, VariableScope } from './engine/types';
import { useActiveInput } from './hooks/useActiveInput';

const HISTORY_STORAGE_KEY = 'fx991ex_pwa_history_v1';
const SETTINGS_STORAGE_KEY = 'fx991ex_pwa_settings_v1';
const SCOPE_STORAGE_KEY = 'fx991ex_pwa_scope_v1';
const FUNC_STORAGE_KEY = 'fx991ex_pwa_funcs_v1';

// One-time cleanup of exact demo values written by earlier builds, so existing
// installations start blank without touching any user-entered data.
const LEGACY_CLEANUP_FLAG = 'fx991ex_pwa_demo_cleanup_v1';
const LEGACY_DEMO_DATA: Record<string, unknown> = {
  fx991ex_pwa_matrix_bank_v1: {
    MatA: { rows: 2, cols: 2, cells: [['2', '1'], ['1', '1']] },
    MatB: { rows: 2, cols: 2, cells: [['2', '-1'], ['-1', '2']] },
    MatC: { rows: 2, cols: 3, cells: [['1', '0', '0'], ['0', '1', '0']] },
    MatD: { rows: 3, cols: 2, cells: [['1', '0'], ['0', '1'], ['0', '0']] },
  },
  fx991ex_pwa_cmatrix_bank_v1: {
    MatA: { rows: 2, cols: 2, cells: [['3+4i', '-2i'], ['-2i', '5∠30']] },
    MatB: { rows: 2, cols: 2, cells: [['1∠0', '0'], ['0', '1∠0']] },
    MatC: { rows: 2, cols: 3, cells: [['1', '0', '0'], ['0', '1', '0']] },
    MatD: { rows: 3, cols: 2, cells: [['1', '0'], ['0', '1'], ['0', '0']] },
  },
  fx991ex_pwa_vector_bank_v1: {
    VctA: { dim: 2, cells: ['1', '2'] },
    VctB: { dim: 2, cells: ['3', '4'] },
    VctC: { dim: 3, cells: ['2', '-1', '2'] },
    VctD: { dim: 3, cells: ['1', '0', '0'] },
  },
  [FUNC_STORAGE_KEY]: { fxExpr: 'x^2 - 2', gxExpr: 'x + 1', hxExpr: '' },
};

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function clearLegacyDemoData() {
  try {
    if (localStorage.getItem(LEGACY_CLEANUP_FLAG)) return;
    localStorage.setItem(LEGACY_CLEANUP_FLAG, '1');
    for (const [key, demo] of Object.entries(LEGACY_DEMO_DATA)) {
      const raw = localStorage.getItem(key);
      if (raw && canonicalJson(JSON.parse(raw)) === canonicalJson(demo)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage errors
  }
}

clearLegacyDemoData();

export function App() {
  const [editor, setExpression] = useState('');
  const expression = arithmetic(editor);
  const [cursorPos, setCursorPos] = useState<number>(0);
  const [committedResult, setCommittedResult] = useState<ResultDisplay | null>(null);
  const [angleUnit, setAngleUnit] = useState<AngleUnit>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved && JSON.parse(saved).angleUnit === 'RAD') return 'RAD';
    } catch {
      // ignore
    }
    return 'DEG';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved && JSON.parse(saved).theme === 'dark') return 'dark';
    } catch {
      // ignore
    }
    return 'light';
  });
  const [mode, changeMode] = useState<CalcMode>('CALCULATE');
  const [scan, setScan] = useState<Scan | null>(null);
  const setMode = useCallback((next: CalcMode) => {
    setScan(null);
    changeMode(next);
  }, []);
  const [shiftActive, setShiftActive] = useState(false);
  const [alphaActive, setAlphaActive] = useState(false);
  const powerDialog = useRef<HTMLDialogElement>(null);
  const [resetPrompt, setResetPrompt] = useState(false);
  const [displayFormat, setDisplayFormat] = useState<DisplayFormat>('DEC');
  const [menuOpen, setMenuOpen] = useState(false);
  const [optnOpen, setOptnOpen] = useState(false);
  const [unitBarOpen, setUnitBarOpen] = useState(false);
  const [constOpen, setConstOpen] = useState(false);
  const [convOpen, setConvOpen] = useState(false);
  const [varInspectorMode, setVarInspectorMode] = useState<'STO' | 'RCL' | null>(null);
  const [solveCalcMode, setSolveCalcMode] = useState<'CALC' | 'SOLVE' | null>(null);
  const [formulas, setFormulas] = useState<CustomFormula[]>(() => loadFormulas());
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [formulasStored, setFormulasStored] = useState(true);
  const [undoStack, setUndoStack] = useState<{editor: string; cursorPos: number}[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyNavIdx, setHistoryNavIdx] = useState<number>(-1);
  const activeInput = useActiveInput();
  const modeBridgeRef = useRef<ModeBridgeHandlers>({});

  const [fxExpr, setFxExpr] = useState<string>(() => {
    try {
      const s = localStorage.getItem(FUNC_STORAGE_KEY);
      const value = s && JSON.parse(s).fxExpr;
      if (typeof value === 'string') return value;
    } catch { /* ignore */ }
    return '';
  });
  const [gxExpr, setGxExpr] = useState<string>(() => {
    try {
      const s = localStorage.getItem(FUNC_STORAGE_KEY);
      const value = s && JSON.parse(s).gxExpr;
      if (typeof value === 'string') return value;
    } catch { /* ignore */ }
    return '';
  });
  const [hxExpr, setHxExpr] = useState<string>(() => {
    try {
      const s = localStorage.getItem(FUNC_STORAGE_KEY);
      const value = s && JSON.parse(s).hxExpr;
      if (typeof value === 'string') return value;
    } catch { /* ignore */ }
    return '';
  });

  const [kxExpr, setKxExpr] = useState<string>(() => {
    try {
      const s = localStorage.getItem(FUNC_STORAGE_KEY);
      const value = s && JSON.parse(s).kxExpr;
      if (typeof value === 'string') return value;
    } catch { /* ignore */ }
    return '';
  });

  const [scope, setScope] = useState<VariableScope>(() => {
    try {
      const s = localStorage.getItem(SCOPE_STORAGE_KEY);
      if (s) {
        return {
          Ans: 0,
          A: 0,
          B: 0,
          C: 0,
          D: 0,
          E: 0,
          F: 0,
          x: 0,
          y: 0,
          M: 0,
          ...deserializeScope(s),
        };
      }
    } catch { /* ignore */ }
    return { Ans: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, x: 0, y: 0, M: 0 };
  });

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      const entries = raw && JSON.parse(raw);
      if (Array.isArray(entries)) {
        return entries.filter(item => item && typeof item.id === 'string' &&
          typeof item.expression === 'string' && typeof item.resultSummary === 'string' &&
          ['label', 'polarSummary', 'rectSummary', 'angleUnit', 'editor'].every(key =>
            item[key] === undefined || typeof item[key] === 'string')).slice(0, 80);
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ angleUnit, theme }));
    } catch {
      // ignore
    }
  }, [angleUnit, theme]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#14232A' : '#C9D1D3');
  }, [theme]);

  const updateFormulas = (next: CustomFormula[]) => {
    setFormulasStored(saveFormulas(next));
    setFormulas(next);
  };

  useEffect(() => {
    try {
      localStorage.setItem(SCOPE_STORAGE_KEY, serializeScope(scope));
    } catch { /* ignore */ }
  }, [scope]);

  useEffect(() => {
    try {
      localStorage.setItem(FUNC_STORAGE_KEY, JSON.stringify({ fxExpr, gxExpr, hxExpr, kxExpr }));
    } catch { /* ignore */ }
  }, [fxExpr, gxExpr, hxExpr, kxExpr]);

  const isExpressionMode = mode === 'CALCULATE' || mode === 'COMPLEX';

  const parameterHint = useMemo(
    () => (isExpressionMode ? getFormulaHint(expression, formulas) : null),
    [expression, formulas, isExpressionMode]
  );

  const canSendToGraph = isExpressionMode && detectExpressionVariables(expression).includes('x');

  const handleSendToGraph = useCallback(() => {
    if (!expression.trim()) return;
    if (!fxExpr.trim()) setFxExpr(expression);
    else if (!gxExpr.trim()) setGxExpr(expression);
    else if (!hxExpr.trim()) setHxExpr(expression);
    else setKxExpr(expression);
    setMode('GRAPH');
  }, [expression, fxExpr, gxExpr, hxExpr, setMode]);

  const livePreview = useMemo(() => {
    if (!isExpressionMode || !expression.trim()) return null;
    // Committing updates Ans and possibly x/y. Re-evaluation would use the new values.
    if (committedResult) return committedResult.isError ? null : committedResult;
    try {
      const res = evaluateExpression(expression, angleUnit, mode, scope, formulas);
      // Partial or invalid unit expressions stay silent while typing.
      return res.isError ? null : res;
    } catch {
      return null;
    }
  }, [expression, angleUnit, mode, scope, formulas, isExpressionMode, committedResult]);

  const insertToken = useCallback(
    (token: string) => {
      setShiftActive(false);
      setAlphaActive(false);
      setHistoryNavIdx(-1);

      // Route keypad input into Matrix/Vector Calc screen when applicable
      if (modeBridgeRef.current.insert?.(token)) {
        return;
      }

      // Route keypad input into any focused mode/overlay input box
      if (activeInput.insertIntoActive(token) || !isExpressionMode) {
        return;
      }

      setUndoStack((u) => [...u.slice(-29), {editor, cursorPos}]);
      const finished = committedResult && !committedResult.isError;
      const continuesAnswer = /^[+−×÷^²³⁻!*/-]/.test(token) || token.startsWith(' ') || token === '∠';
      const before = finished ? (continuesAnswer ? 'Ans' : '') : editor.slice(0, cursorPos);
      const after = finished ? '' : editor.slice(cursorPos);
      const next = token === '/' ? addFraction(before, after)
        : { text: before + token + after, cursor: before.length + token.length };
      setExpression(next.text);
      setCursorPos(next.cursor);
      setCommittedResult(null);
      setDisplayFormat('DEC');
    },
    [cursorPos, editor, committedResult, activeInput, isExpressionMode]
  );

  const evaluatedScope = useRef<VariableScope>({});
  const handleEvaluate = useCallback((overrideScope?: VariableScope, unit = angleUnit) => {
    if (!expression.trim()) return;
    const activeScope = overrideScope ?? scope;
    evaluatedScope.current = activeScope;
    const res = evaluateExpression(expression, unit, mode, activeScope, formulas);
    setCommittedResult(res);
    setDisplayFormat('DEC');
    setShiftActive(false);
    setAlphaActive(false);

    if (!res.isError && res.rawValue !== null) {
      setScope((prev) => ({ ...prev, ...(unit === angleUnit ? activeScope : {}), ...res.coordinates, Ans: res.rawValue }));
      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        expression,
        editor: editor !== expression ? editor : undefined,
        resultSummary: res.primaryText,
        rectSummary: res.rectText,
        polarSummary: res.polarText,
        mode,
        angleUnit: unit,
        timestamp: Date.now(),
      };
      if (unit === angleUnit) setHistory((prev) => [entry, ...prev].slice(0, 80));
    }
  }, [expression, editor, angleUnit, mode, scope, formulas]);

  const toggleAngle = useCallback(() => {
    const next = angleUnit === 'DEG' ? 'RAD' : 'DEG';
    setAngleUnit(next);
    if (isExpressionMode && committedResult) handleEvaluate(evaluatedScope.current, next);
    else if (committedResult) setCommittedResult(null);
  }, [angleUnit, isExpressionMode, committedResult, handleEvaluate]);

  const handleAction = useCallback(
    (
      action:
        | 'RESET' | 'OFF' | 'FACT' | 'DMS'
        | 'EVAL'
        | 'DEL'
        | 'AC'
        | 'MENU'
        | 'OPTN'
        | 'UNIT'
        | 'CONST'
        | 'CONV'
        | 'CALC'
        | 'SOLVE'
        | 'UNDO'
        | 'SD'
        | 'ENG'
        | 'STO'
        | 'RCL'
        | 'M_PLUS'
        | 'M_MINUS'
        | 'ANGLE_TOGGLE'
        | 'LEFT'
        | 'RIGHT'
        | 'UP'
        | 'DOWN'
        | 'OK'
    ) => {
      setShiftActive(false);
      setAlphaActive(false);

      switch (action) {
        case 'RESET':
        case 'OFF':
          setResetPrompt(action === 'RESET');
          powerDialog.current?.showModal();
          break;
        case 'DMS':
          if (!isExpressionMode || !committedResult || committedResult.isError) insertToken('°');
          else setDisplayFormat(prev => prev === 'DMS' ? 'DEC' : 'DMS');
          break;
        case 'FACT':
          if (isExpressionMode && committedResult && !committedResult.isError)
            setDisplayFormat(prev => prev === 'FACT' ? 'DEC' : 'FACT');
          break;
        case 'EVAL':
          if (activeInput.submitActive()) return;
          if (modeBridgeRef.current.eval?.()) return;
          if (isExpressionMode) handleEvaluate();
          break;
        case 'DEL':
          if (activeInput.backspaceActive() || !isExpressionMode) return;
          if (cursorPos > 0) {
            setCommittedResult(null);
            const next = erase(editor, cursorPos);
            if (next.text !== editor) setUndoStack((u) => [...u.slice(-29), {editor, cursorPos}]);
            setExpression(next.text);
            setCursorPos(next.cursor);
          }
          break;
        case 'UNDO':
          if (activeInput.undoActive() || !isExpressionMode) return;
          if (undoStack.length > 0) {
            setCommittedResult(null);
            const prevExpr = undoStack[undoStack.length - 1];
            setUndoStack((u) => u.slice(0, -1));
            setExpression(prevExpr.editor);
            setCursorPos(prevExpr.cursorPos);
          }
          break;
        case 'AC':
          if (menuOpen) { setMenuOpen(false); return; }
          if (optnOpen) { setOptnOpen(false); return; }
          if (unitBarOpen) { setUnitBarOpen(false); return; }
          if (constOpen) { setConstOpen(false); return; }
          if (convOpen) { setConvOpen(false); return; }
          if (varInspectorMode) { setVarInspectorMode(null); return; }
          if (solveCalcMode) { setSolveCalcMode(null); return; }
          if (modeBridgeRef.current.ac?.()) return;
          if (activeInput.clearActiveValue() || !isExpressionMode) return;
          setUndoStack((u) => [...u.slice(-29), {editor, cursorPos}]);
          setExpression('');
          setCursorPos(0);
          setCommittedResult(null);
          setDisplayFormat('DEC');
          setHistoryNavIdx(-1);
          break;
        case 'MENU':
          setOptnOpen(false); setUnitBarOpen(false); setConstOpen(false); setConvOpen(false); setVarInspectorMode(null);
          setMenuOpen((o) => !o);
          break;
        case 'OPTN':
          setMenuOpen(false); setUnitBarOpen(false); setConstOpen(false); setConvOpen(false); setVarInspectorMode(null);
          setOptnOpen((o) => !o);
          break;
        case 'UNIT':
          setMenuOpen(false); setOptnOpen(false); setConstOpen(false); setConvOpen(false); setVarInspectorMode(null);
          setUnitBarOpen((o) => !o);
          break;
        case 'CONST':
          setMenuOpen(false); setOptnOpen(false); setUnitBarOpen(false); setConvOpen(false); setVarInspectorMode(null);
          setConstOpen((o) => !o);
          break;
        case 'CONV':
          setMenuOpen(false); setOptnOpen(false); setUnitBarOpen(false); setConstOpen(false); setVarInspectorMode(null);
          setConvOpen((o) => !o);
          break;
        case 'CALC':
          setSolveCalcMode((m) => (m === 'CALC' ? null : 'CALC'));
          break;
        case 'SOLVE':
          setSolveCalcMode((m) => (m === 'SOLVE' ? null : 'SOLVE'));
          break;
        case 'STO':
          setMenuOpen(false); setOptnOpen(false); setUnitBarOpen(false); setConstOpen(false); setConvOpen(false);
          setVarInspectorMode((m) => (m === 'STO' ? null : 'STO'));
          break;
        case 'RCL':
          setMenuOpen(false); setOptnOpen(false); setUnitBarOpen(false); setConstOpen(false); setConvOpen(false);
          setVarInspectorMode((m) => (m === 'RCL' ? null : 'RCL'));
          break;
        case 'M_PLUS': {
          const val = committedResult && !committedResult.isError ? committedResult.rawValue : livePreview?.rawValue;
          if (typeof val === 'number' && Number.isFinite(val)) {
            setScope((prev) => ({ ...prev, M: (Number(prev.M) || 0) + val }));
          }
          break;
        }
        case 'M_MINUS': {
          const val = committedResult && !committedResult.isError ? committedResult.rawValue : livePreview?.rawValue;
          if (typeof val === 'number' && Number.isFinite(val)) {
            setScope((prev) => ({ ...prev, M: (Number(prev.M) || 0) - val }));
          }
          break;
        }
        case 'SD':
          setDisplayFormat((prev) => {
            if (prev === 'DEC') return committedResult?.exactLatex ? 'EXACT' : 'DEC';
            if (prev === 'EXACT') return committedResult?.mixedLatex ? 'MIXED' : 'DEC';
            return 'DEC';
          });
          break;
        case 'ENG':
          setDisplayFormat((prev) => (prev === 'ENG' ? 'DEC' : 'ENG'));
          break;
        case 'ANGLE_TOGGLE':
          toggleAngle();
          break;
        case 'LEFT':
          if (activeInput.moveActiveCursor(-1) || !isExpressionMode) return;
          setCommittedResult(null);
          setCursorPos((p) => Math.max(0, p - 1));
          break;
        case 'RIGHT':
          if (activeInput.moveActiveCursor(1) || !isExpressionMode) return;
          setCommittedResult(null);
          setCursorPos((p) => Math.min(editor.length, p + 1));
          break;
        case 'UP':
        case 'DOWN': {
          if (!isExpressionMode) return;
          const next = vertical(editor, cursorPos, action === 'UP');
          if (next !== undefined && !committedResult) {
            setCursorPos(next);
            break;
          }
          if (action === 'UP' && history.length > 0) {
            setCommittedResult(null);
            const nextIdx = Math.min(history.length - 1, historyNavIdx + 1);
            setHistoryNavIdx(nextIdx);
            const expr = history[nextIdx].editor ?? history[nextIdx].expression;
            setExpression(expr);
            setCursorPos(expr.length);
          }
          if (action === 'UP') break;
          if (historyNavIdx > 0) {
            setCommittedResult(null);
            const nextIdx = historyNavIdx - 1;
            setHistoryNavIdx(nextIdx);
            const expr = history[nextIdx].editor ?? history[nextIdx].expression;
            setExpression(expr);
            setCursorPos(expr.length);
          } else if (historyNavIdx === 0) {
            setCommittedResult(null);
            setHistoryNavIdx(-1);
            setExpression('');
            setCursorPos(0);
          }
          break;
        }
        case 'OK':
          if (menuOpen) setMenuOpen(false);
          else if (activeInput.submitActive()) return;
          else if (modeBridgeRef.current.eval?.()) return;
          else if (isExpressionMode) handleEvaluate();
          break;
      }
    },
    [
      activeInput,
      insertToken,
      isExpressionMode,
      handleEvaluate,
      toggleAngle,
      cursorPos,
      menuOpen,
      optnOpen,
      unitBarOpen,
      constOpen,
      convOpen,
      varInspectorMode,
      solveCalcMode,
      undoStack,
      editor,
      committedResult,
      livePreview,
      history,
      historyNavIdx,
    ]
  );

  // Physical Keyboard Bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        // Don't hijack native typing inside overlays/Matrix/Spreadsheet cells.
        return;
      }

      if (menuOpen) {
        const modeMap: Record<string, CalcMode> = {
          '1': 'CALCULATE',
          '2': 'COMPLEX',
          '3': 'BASE_N',
          '4': 'MATRIX',
          '5': 'COMPLEX_MATRIX',
          '6': 'VECTOR',
          '7': 'EQUATION',
          '8': 'FORMULAS',
          '9': 'STATISTICS',
          a: 'DISTRIBUTION',
          b: 'SPREADSHEET',
          c: 'TABLE',
          d: 'INEQUALITY',
          e: 'RATIO',
          f: 'GRAPH',
          g: 'MATH_BOX',
        };
        const mapped = modeMap[e.key.toLowerCase()];
        if (mapped) {
          e.preventDefault();
          setMode(mapped);
          setMenuOpen(false);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setMenuOpen(false);
          return;
        }
        // Swallow other keys while menu is open (use keypad/menu buttons).
        if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') {
          e.preventDefault();
          return;
        }
      }

      // Global shortcuts (safe outside text inputs).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleAction('UNDO');
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        handleAction('AC');
        return;
      }

      if (e.key === 'Enter' || (e.key === '=' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        // "=" evaluates in expression mode; in other modes it can still trigger eval/bridges.
        e.preventDefault();
        handleAction('EVAL');
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleAction('DEL');
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (!isExpressionMode) return;
        e.preventDefault();
        handleAction('LEFT');
        return;
      }
      if (e.key === 'ArrowRight') {
        if (!isExpressionMode) return;
        e.preventDefault();
        handleAction('RIGHT');
        return;
      }
      if (e.key === 'ArrowUp') {
        if (!isExpressionMode) return;
        e.preventDefault();
        handleAction('UP');
        return;
      }
      if (e.key === 'ArrowDown') {
        if (!isExpressionMode) return;
        e.preventDefault();
        handleAction('DOWN');
        return;
      }

      // Character/math input goes to the main expression only in expression modes.
      // (Mode panels with their own inputs are protected by the focused-input guard above.)
      if (!isExpressionMode) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '*') {
        e.preventDefault();
        insertToken('×');
      } else if (e.key === '/') {
        e.preventDefault();
        insertToken('÷');
      } else if (e.key === '-') {
        e.preventDefault();
        insertToken('−');
      } else if (e.key === '<' || e.key === '@') {
        e.preventDefault();
        insertToken('∠');
      } else if (/^[0-9a-zA-Z.+(),^ ]$/.test(e.key)) {
        e.preventDefault();
        insertToken(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, isExpressionMode, handleAction, insertToken, setMode]);

  const replaceExpression = (value: string) => {
    activeInput.clearActiveInput();
    setUndoStack((u) => [...u.slice(-29), {editor, cursorPos}]);
    setExpression(value);
    setCursorPos(value.length);
    setCommittedResult(null);
    setDisplayFormat('DEC');
    setHistoryNavIdx(-1);
  };

  const loadCalculationValue = (value: string) => {
    setMode('CALCULATE');
    replaceExpression(value);
  };

  const openScan = (value: Scan) => {
    if (value.mode === 'SYMBOLIC') return;
    activeInput.clearActiveInput();
    if ('unit' in value && value.unit) setAngleUnit(value.unit);
    if (value.mode === 'GRAPH') {
      const [f, g = '', h = '', k = ''] = value.curves;
      setFxExpr(f);
      setGxExpr(g);
      setHxExpr(h);
      setKxExpr(k);
    } else if (value.mode === 'CALCULATE' || value.mode === 'COMPLEX') {
      replaceExpression(value.expression);
    }
    setScan(value);
    changeMode(value.mode);
  };

  const renderModePanel = () => {
    if (mode === 'BASE_N') {
      return (
        <BaseNPanel
          scan={scan?.mode === 'BASE_N' ? scan : undefined}
          bridgeRef={modeBridgeRef}
          onOpenOptn={() => setOptnOpen(true)}
        />
      );
    }
    if (mode === 'MATRIX') {
      return (
        <MatrixPanel
          scan={scan?.mode === 'MATRIX' ? scan : undefined}
          key={scan?.mode === 'MATRIX' ? 'SCAN_MATRIX' : 'MATRIX'}
          isComplexMode={false}
          angleUnit={angleUnit}
          bridgeRef={modeBridgeRef}
          onOpenOptn={() => setOptnOpen(true)}
        />
      );
    }
    if (mode === 'COMPLEX_MATRIX') {
      return (
        <MatrixPanel
          key="COMPLEX_MATRIX"
          isComplexMode={true}
          angleUnit={angleUnit}
          bridgeRef={modeBridgeRef}
          onOpenOptn={() => setOptnOpen(true)}
        />
      );
    }
    if (mode === 'VECTOR') {
      return (
        <VectorPanel
          angleUnit={angleUnit}
          bridgeRef={modeBridgeRef}
          onOpenOptn={() => setOptnOpen(true)}
        />
      );
    }
    if (mode === 'EQUATION') return <EquationPanel scan={scan?.mode === 'EQUATION' ? scan : undefined} angleUnit={angleUnit} />;
    if (mode === 'FORMULAS') {
      return (
        <FormulasPanel
          formulasStored={formulasStored}
          formulas={formulas}
          scope={scope}
          history={history}
          onSettings={() => setAiSettingsOpen(true)}
          onUseResult={loadCalculationValue}
          angleUnit={angleUnit}
          onSaveFormula={(f) => {
            const exists = formulas.some((p) => p.id === f.id);
            updateFormulas(exists ? formulas.map((p) => (p.id === f.id ? f : p)) : [...formulas, f]);
          }}
          onDeleteFormula={(id) => updateFormulas(formulas.filter((p) => p.id !== id))}
          onInsertIntoCalculate={loadCalculationValue}
        />
      );
    }
    if (mode === 'STATISTICS') return <StatisticsPanel />;
    if (mode === 'DISTRIBUTION') return <DistributionPanel />;
    if (mode === 'SPREADSHEET') return <SpreadsheetPanel />;
    if (mode === 'TABLE') {
      return (
        <TablePanel
          fxExpr={fxExpr}
          gxExpr={gxExpr}
          onChangeFx={setFxExpr}
          onChangeGx={setGxExpr}
          angleUnit={angleUnit}
          scope={scope}
          formulas={formulas}
        />
      );
    }
    if (mode === 'INEQUALITY') return <InequalityPanel />;
    if (mode === 'RATIO') return <RatioPanel />;
    if (mode === 'GRAPH') {
      return (
        <GraphPanel
          fxExpr={fxExpr}
          gxExpr={gxExpr}
          hxExpr={hxExpr}
          kxExpr={kxExpr}
          onChangeKx={setKxExpr}
          onChangeFx={setFxExpr}
          onChangeGx={setGxExpr}
          onChangeHx={setHxExpr}
          angleUnit={angleUnit}
          scope={scope}
          formulas={formulas}
        />
      );
    }
    if (mode === 'MATH_BOX') return <MathBoxPanel />;
    return undefined;
  };

  return (
    <OpenAiSettings.Provider value={() => setAiSettingsOpen(true)}>
    <div className="min-h-dvh w-full flex flex-col items-center p-2 sm:p-4">
      <div className="w-full max-w-[440px] my-auto flex flex-col gap-3 rounded-2xl border cl-app-shell p-3 sm:p-4">
        <dialog ref={powerDialog} onKeyDown={event => event.stopPropagation()}
          aria-label={resetPrompt ? 'Reset calculation' : 'Calculator asleep'}
          className="m-auto w-[min(90vw,22rem)] rounded-xl bg-lab-screen p-5 text-lab-ink backdrop:bg-black/90">
          {resetPrompt && <>
            <h2 className="font-semibold">Reset calculation?</h2>
            <p className="my-3 text-sm">Clear the expression, Ans and variables, then return to Calculate in DEG. History, saved formulas, matrix and vector banks, and AI settings stay on this device.</p>
          </>}
          <div className="flex justify-end gap-3">
            <button type="button" autoFocus className="rounded-lg bg-lab-action px-4 py-2"
              onClick={() => powerDialog.current?.close()}>{resetPrompt ? 'Cancel' : 'ON'}</button>
            {resetPrompt && <button type="button" className="rounded-lg border border-lab-ink px-4 py-2"
              onClick={() => {
                powerDialog.current?.close();
                loadCalculationValue('');
                setScope({ Ans: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, x: 0, y: 0, M: 0 });
                setUndoStack([]);
                setAngleUnit('DEG');
                setSolveCalcMode(null);
                setHistoryOpen(false);
                setMenuOpen(false);
                setOptnOpen(false);
                setVarInspectorMode(null);
                setConstOpen(false);
                setConvOpen(false);
                setUnitBarOpen(false);
              }}>Reset</button>}
          </div>
        </dialog>
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1 select-none">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xs font-bold min-[350px]:tracking-[0.22em] uppercase cl-brand-name">
              CalcLab
            </span>
            <span className="hidden min-[430px]:inline text-[10px] font-mono cl-brand-sub truncate">Scientific Calculator</span>
          </div>
          <div className="flex items-center gap-1 min-[380px]:gap-2 shrink-0">
            <ManualButton mode={mode} />
            <InstallButton />
            <AiSettingsButton open={aiSettingsOpen} setOpen={setAiSettingsOpen} />
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="cl-theme-toggle"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Top LCD Panel + Overlays */}
        <div className="relative">
          <LcdPanel
            expression={expression}
            editor={editor}
            cursorPos={cursorPos}
            livePreview={livePreview}
            committedResult={committedResult}
            angleUnit={angleUnit}
            onToggleAngle={toggleAngle}
            onFix={(fixed) => {
              if (!safeScalarExpression(fixed, formulas.map(f => f.name))) {
                throw new Error('Could not verify the proposed expression. Your input is unchanged.');
              }
              const checked = evaluateExpression(fixed, angleUnit, mode, scope, formulas);
              if (checked.isError || checked.rawValue === null) throw new Error('The proposed fix still gives an error.');
              replaceExpression(fixed);
            }}
            mode={mode}
            shiftActive={shiftActive}
            alphaActive={alphaActive}
            displayFormat={displayFormat}
            history={history}
            historyOpen={historyOpen}
            onToggleHistory={() => setHistoryOpen((o) => !o)}
            onScan={openScan}
            onSelectHistory={loadCalculationValue}
            onSelectResult={loadCalculationValue}
            onUpdateHistoryLabel={(id, label) =>
              setHistory((prev) => prev.map((h) => (h.id === id ? { ...h, label } : h)))
            }
            onDeleteHistory={(id) =>
              setHistory((prev) => prev.filter((h) => h.id !== id))
            }
            onClearHistory={() => setHistory([])}
            onOpenMenu={() => setMenuOpen(true)}
            onFocusMainDisplay={() => activeInput.clearActiveInput()}
            onMoveCursor={(pos) => {
              activeInput.clearActiveInput();
              setCommittedResult(null);
              setCursorPos(pos);
            }}
            parameterHint={parameterHint}
            onSendToGraph={canSendToGraph ? handleSendToGraph : undefined}
            scope={scope}
            formulas={formulas}
            activeHistoryIndex={historyOpen ? historyNavIdx : -1}
          >
            {renderModePanel()}
          </LcdPanel>

          {menuOpen && (
            <MenuOverlay
              currentMode={mode}
              onSelectMode={(m) => {
                setMode(m);
                setMenuOpen(false);
              }}
              onClose={() => setMenuOpen(false)}
            />
          )}

          {optnOpen && (
            <OptnOverlay
              mode={mode}
              onInsert={(tok) => insertToken(tok)}
              onMatrixOptn={(action) => modeBridgeRef.current.matrixOptn?.(action)}
              onVectorOptn={(action) => modeBridgeRef.current.vectorOptn?.(action)}
              onBaseNOptn={(action) => modeBridgeRef.current.baseNOptn?.(action)}
              onOpenUnitBar={() => {
                setOptnOpen(false);
                setUnitBarOpen(true);
              }}
              onClose={() => setOptnOpen(false)}
            />
          )}

          {unitBarOpen && (
            <UnitChipBar
              onInsert={(tok) => insertToken(tok)}
              onClose={() => setUnitBarOpen(false)}
            />
          )}

          {constOpen && (
            <ConstOverlay
              onInsert={(tok) => insertToken(tok)}
              onClose={() => setConstOpen(false)}
            />
          )}

          {convOpen && (
            <ConvOverlay
              onInsert={(tok) => insertToken(tok)}
              onClose={() => setConvOpen(false)}
            />
          )}

          {varInspectorMode && (
            <VariableInspector
              mode={varInspectorMode}
              scope={scope}
              angleUnit={angleUnit}
              committedResult={committedResult}
              fxExpr={fxExpr}
              gxExpr={gxExpr}
              onStoreVar={(name) => {
                if (committedResult && !committedResult.isError && committedResult.rawValue !== null) {
                  setScope((prev) => ({ ...prev, [name]: committedResult.rawValue }));
                }
                setVarInspectorMode(null);
              }}
              onRecallVar={(name) => {
                insertToken(name);
                setVarInspectorMode(null);
              }}
              onEditVar={(name, val) => setScope((prev) => ({ ...prev, [name]: val }))}
              onClearAll={() =>
                setScope({ Ans: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, x: 0, y: 0, M: 0 })
              }
              onClose={() => setVarInspectorMode(null)}
            />
          )}
        </div>

        {/* Multi-Variable CALC / Newton-Raphson SOLVE Bar */}
        {solveCalcMode && (
          <SolveCalcBar
            key={solveCalcMode}
            mode={solveCalcMode}
            calcMode={mode}
            expression={expression}
            angleUnit={angleUnit}
            scope={scope}
            formulas={formulas}
            onUpdateScope={(updates) => setScope((prev) => ({ ...prev, ...updates }))}
            onEvaluateWithVars={(overrideScope) => handleEvaluate(overrideScope)}
            onFixExpression={replaceExpression}
            onClose={() => setSolveCalcMode(null)}
          />
        )}

        {/* 991EX-Style Tactile Keypad */}
        <Keypad
          shiftActive={shiftActive}
          alphaActive={alphaActive}
          onToggleShift={() => {
            setShiftActive((s) => !s);
            setAlphaActive(false);
          }}
          onToggleAlpha={() => {
            setAlphaActive((a) => !a);
            setShiftActive(false);
          }}
          onInsert={insertToken}
          onAction={handleAction}
        />
      </div>
    </div>
    </OpenAiSettings.Provider>
  );
}

export default App;
