import { PhasorToggle } from '../components/PhasorDiagram';
import { FixPill, StepsDrawer } from '../components/StepsDrawer';
import { describeOperands, safeScalarExpression } from '../lib/calculationHints';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Copy,
  Edit3,
  Grid3X3,
  Play,
  Trash2,
} from 'lucide-react';
import {
  evaluateMatrixExpression,
  type MatrixBank,
  type MatrixEvalOutcome,
  type MatrixOptnAction,
  type MatrixSlot,
  type MatrixVarName,
  type ModeBridgeHandlers,
  type StoredMatrix,
} from '../engine/matrixVectorEngine';
import {
  formatMatrixResult,
  parseColumnVector,
  parseCellToComplex,
  parseMatrixCells,
  type MatrixResultCell,
} from '../engine/solvers';
import { math } from '../engine/mathEngine';
import type { AngleUnit } from '../engine/types';

interface MatrixPanelProps {
  isComplexMode: boolean;
  angleUnit: AngleUnit;
  bridgeRef?: React.MutableRefObject<ModeBridgeHandlers>;
  onOpenOptn?: () => void;
}

type MatrixView = 'DEFINE' | 'EDIT_PICK' | 'EDIT' | 'CALC' | 'SOLVE';
type SolverOp = 'SOLVE' | 'DET' | 'INV' | 'TRN';

interface SolverResult {
  op: SolverOp;
  label: string;
  vector?: (MatrixResultCell & { real: number; imag: number })[];
  cell?: MatrixResultCell;
  grid?: MatrixResultCell[][];
  stored: StoredMatrix;
}

const SLOTS: MatrixSlot[] = ['MatA', 'MatB', 'MatC', 'MatD'];
const DIMS = [1, 2, 3, 4] as const;
const SINGULAR_ERROR = 'Math ERROR: singular matrix (det = 0)';
const SUBSCRIPTS = ['x₁', 'x₂', 'x₃', 'x₄'];

const createGrid = (rows: number, cols: number, identity = false): string[][] =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (identity && r === c ? '1' : ''))
  );

const clampDim = (n: number): number => Math.max(1, Math.min(4, Math.round(n)));

const resizeGrid = (prev: string[][], rows: number, cols: number): string[][] =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => prev[r]?.[c] ?? '')
  );

function getDefaultBank(): MatrixBank {
  return {
    MatA: { rows: 2, cols: 2, cells: createGrid(2, 2) },
    MatB: { rows: 2, cols: 2, cells: createGrid(2, 2) },
    MatC: { rows: 2, cols: 3, cells: createGrid(2, 3) },
    MatD: { rows: 3, cols: 2, cells: createGrid(3, 2) },
  };
}

function loadBank(storageKey: string): MatrixBank {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MatrixBank>;
      const fallback = getDefaultBank();
      const result: MatrixBank = { ...fallback };
      for (const s of SLOTS) {
        const m = parsed[s];
        if (
          m &&
          typeof m.rows === 'number' &&
          typeof m.cols === 'number' &&
          Array.isArray(m.cells)
        ) {
          const rows = clampDim(m.rows);
          const cols = clampDim(m.cols);
          result[s] = {
            rows,
            cols,
            cells: resizeGrid(m.cells, rows, cols),
          };
        }
      }
      return result;
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultBank();
}

function loadMatAns(storageKey: string): StoredMatrix | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const m = JSON.parse(raw) as StoredMatrix | null;
      if (m && typeof m.rows === 'number' && typeof m.cols === 'number' && Array.isArray(m.cells)) {
        const rows = clampDim(m.rows);
        const cols = clampDim(m.cols);
        return { rows, cols, cells: resizeGrid(m.cells, rows, cols) };
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export const MatrixPanel: React.FC<MatrixPanelProps> = ({
  isComplexMode,
  angleUnit,
  bridgeRef,
  onOpenOptn,
}) => {
  const bankKey = isComplexMode ? 'fx991ex_pwa_cmatrix_bank_v1' : 'fx991ex_pwa_matrix_bank_v1';
  const ansKey = isComplexMode ? 'fx991ex_pwa_cmatrix_ans_v1' : 'fx991ex_pwa_matrix_ans_v1';

  const [bank, setBank] = useState<MatrixBank>(() => loadBank(bankKey));
  const [matAns, setMatAns] = useState<StoredMatrix | null>(() => loadMatAns(ansKey));
  const [view, setView] = useState<MatrixView>('DEFINE');

  // Define wizard state (exact fx-991EX flow: pick MatA-D -> rows 1-4 -> cols 1-4 -> Editor)
  const [defineSlot, setDefineSlot] = useState<MatrixSlot | null>(null);
  const [defineRows, setDefineRows] = useState<number | null>(null);

  // Editor state
  const [activeSlot, setActiveSlot] = useState<MatrixSlot>('MatA');
  const [stoMenuOpen, setStoMenuOpen] = useState(false);
  const cellRefs = useRef<(HTMLInputElement | null)[][]>([]);

  // Calculation screen state
  const [expr, setExpr] = useState<string>('');
  const [lastExprLabel, setLastExprLabel] = useState<string>('');
  const [derivation, setDerivation] = useState({expression:'', angleUnit});
  const calculationMode = isComplexMode ? 'COMPLEX_MATRIX' : 'MATRIX';
  const [calcResult, setCalcResult] = useState<MatrixEvalOutcome | null>(null);
  const [showingMatAnsScreen, setShowingMatAnsScreen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const exprInputRef = useRef<HTMLInputElement | null>(null);

  // Complex Matrix / Phasor Solver state (Ax = b, Det, Inv, Transpose)
  const [solveSlot, setSolveSlot] = useState<MatrixVarName>('MatA');
  const [rhsVec, setRhsVec] = useState<string[]>(() => ['', '', '', '']);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [solverInput, setSolverInput] = useState({expression:'', angleUnit, op:'SOLVE' as SolverOp});
  const [copiedToMatAns, setCopiedToMatAns] = useState(false);

  // Persist bank & MatAns
  useEffect(() => {
    try {
      localStorage.setItem(bankKey, JSON.stringify(bank));
    } catch {
      // ignore storage errors
    }
  }, [bank, bankKey]);

  useEffect(() => {
    try {
      if (matAns) localStorage.setItem(ansKey, JSON.stringify(matAns));
      else localStorage.removeItem(ansKey);
    } catch {
      // ignore storage errors
    }
  }, [matAns, ansKey]);

  // Helper to commit Define Matrix dimensions and jump to Editor
  const finalizeDefine = useCallback((slot: MatrixSlot, rows: number, cols: number) => {
    setBank((prev) => ({
      ...prev,
      [slot]: {
        rows,
        cols,
        cells: resizeGrid(prev[slot].cells, rows, cols),
      },
    }));
    setActiveSlot(slot);
    setDefineSlot(null);
    setDefineRows(null);
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT');
    setTimeout(() => cellRefs.current[0]?.[0]?.focus(), 0);
  }, []);

  const openDefineWizard = useCallback(() => {
    setDefineSlot(null);
    setDefineRows(null);
    setStoMenuOpen(false);
    setError(null);
    setView('DEFINE');
  }, []);

  const openEditPicker = useCallback(() => {
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT_PICK');
  }, []);

  const openEditor = useCallback((slot: MatrixSlot) => {
    setActiveSlot(slot);
    setStoMenuOpen(false);
    setError(null);
    setView('EDIT');
    setTimeout(() => cellRefs.current[0]?.[0]?.focus(), 0);
  }, []);

  const openCalcScreen = useCallback((focusInput = true) => {
    setStoMenuOpen(false);
    setError(null);
    setView('CALC');
    if (focusInput) {
      setTimeout(() => exprInputRef.current?.focus(), 0);
    }
  }, []);

  const openSolveScreen = useCallback(() => {
    setStoMenuOpen(false);
    setError(null);
    setSolverResult(null);
    setCopiedToMatAns(false);
    setView('SOLVE');
  }, []);

  // Copy source matrix to destination slot (fx-991EX STO behavior)
  const copyMatrixToSlot = useCallback((source: StoredMatrix, dest: MatrixSlot) => {
    setBank((prev) => ({
      ...prev,
      [dest]: {
        rows: source.rows,
        cols: source.cols,
        cells: source.cells.map((r) => [...r]),
      },
    }));
    setActiveSlot(dest);
    setStoMenuOpen(false);
    setShowingMatAnsScreen(false);
    setError(null);
    setView('EDIT');
  }, []);

  // Insert a token into the Matrix Calculation expression (with MatAns auto-carry!)
  const insertCalcToken = useCallback(
    (token: string) => {
      setError(null);
      setView('CALC');
      const isCarryOp = /^[+−\-×*÷/]|^⁻¹|^²|^³|^ᵀ|^ᴴ/.test(token);
      const input = exprInputRef.current;

      setExpr((prev) => {
        if (showingMatAnsScreen && calcResult?.kind === 'matrix') {
          const next = isCarryOp ? `MatAns${token}` : token;
          setShowingMatAnsScreen(false);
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
    [showingMatAnsScreen, calcResult]
  );

  // Evaluate Matrix Calculation Expression
  const evaluateCalc = useCallback(() => {
    setError(null);
    if (!expr.trim()) {
      setError('Syntax ERROR: enter a matrix expression');
      return;
    }
    try {
      const outcome = evaluateMatrixExpression(expr, bank, matAns, angleUnit);
      setDerivation({expression: describeOperands(expr, bank, 'MatAns', matAns), angleUnit});
      setLastExprLabel(expr.trim());
      setCalcResult(outcome);
      if (outcome.kind === 'matrix') {
        setMatAns(outcome.stored);
        setShowingMatAnsScreen(true);
      } else {
        setShowingMatAnsScreen(false);
      }
    } catch (e) {
      setCalcResult(null);
      setShowingMatAnsScreen(false);
      setError(e instanceof Error ? e.message : 'Syntax ERROR');
    }
  }, [expr, bank, matAns, angleUnit]);

  // mathjs-backed Complex Matrix / Phasor Solver actions
  const runSolverOp = useCallback(
    (op: SolverOp) => {
      setError(null);
      setSolverResult(null);
      setCopiedToMatAns(false);
      const mat = solveSlot === 'MatAns' ? matAns : bank[solveSlot];
      if (!mat) {
        setError(`Dimension ERROR: ${solveSlot} is undefined`);
        return;
      }
      if (op !== 'TRN' && mat.rows !== mat.cols) {
        setError(`Dimension ERROR: ${op === 'DET' ? 'Det' : 'Ax=b / Inv'} requires square ${solveSlot} (${mat.rows}×${mat.cols})`);
        return;
      }
      setSolverInput({
        op, angleUnit,
        expression: op + ' A = ' + JSON.stringify(mat.cells) +
          (op === 'SOLVE' ? ', b = ' + JSON.stringify(rhsVec.slice(0, mat.rows)) : ''),
      });
      try {
        const A = math.matrix(parseMatrixCells(mat.cells, angleUnit));
        if (op === 'SOLVE' || op === 'INV') {
          // Scale rows before checking rank so tiny, well-conditioned matrices work.
          const scaled = A.toArray() as { re: number; im: number }[][];
          const normalized = scaled.map(row => {
            const scale = Math.max(...row.map(z => Math.hypot(z.re, z.im)));
            if (!scale) throw new Error('Singular matrix');
            return row.map(z => math.complex(z.re / scale, z.im / scale));
          });
          const detVal = math.det(math.matrix(normalized));
          const detAbs = math.isComplex(detVal)
            ? Math.hypot(detVal.re, detVal.im)
            : Math.abs(Number(detVal));
          // mathjs lusolve can return bogus values for singular systems, so guard via det
          if (!Number.isFinite(detAbs) || detAbs <= Number.EPSILON * mat.rows) {
            setError(SINGULAR_ERROR);
            return;
          }
        }

        const toStored = (grid: MatrixResultCell[][]): StoredMatrix => ({
          rows: grid.length,
          cols: grid[0]?.length ?? 0,
          cells: grid.map((row) => row.map((cell) => cell.rect.replace(/\s+/g, ''))),
        });

        if (op === 'SOLVE') {
          const bCol = parseColumnVector(rhsVec.slice(0, mat.rows), angleUnit).map((v) => [v]);
          const grid = formatMatrixResult(math.lusolve(A, math.matrix(bCol)), angleUnit);
          setSolverResult({
            op,
            label: `${solveSlot}·x = b`,
            vector: grid.map((row) => row[0]),
            stored: toStored(grid),
          });
        } else if (op === 'DET') {
          const detVal = math.det(A);
          const cell = formatMatrixResult(math.matrix([[detVal]]), angleUnit)[0][0];
          setSolverResult({
            op,
            label: `Det(${solveSlot})`,
            cell,
            stored: { rows: 1, cols: 1, cells: [[cell.rect.replace(/\s+/g, '')]] },
          });
        } else if (op === 'INV') {
          const grid = formatMatrixResult(math.inv(A), angleUnit);
          setSolverResult({ op, label: `${solveSlot}⁻¹`, grid, stored: toStored(grid) });
        } else {
          const grid = formatMatrixResult(math.transpose(A), angleUnit);
          setSolverResult({ op, label: `${solveSlot}ᵀ`, grid, stored: toStored(grid) });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : '';
        setError(/singular|zero pivot|division by zero|divide by zero/i.test(msg) ? SINGULAR_ERROR : msg || 'Math ERROR');
      }
    },
    [solveSlot, matAns, bank, rhsVec, angleUnit]
  );

  const copySolverResultToMatAns = useCallback(() => {
    if (!solverResult) return;
    setMatAns(solverResult.stored);
    setCopiedToMatAns(true);
    setError(null);
  }, [solverResult]);

  const resizeSolverMatrix = useCallback(
    (n: number) => {
      if (solveSlot === 'MatAns') return;
      setBank((prev) => ({
        ...prev,
        [solveSlot]: { rows: n, cols: n, cells: resizeGrid(prev[solveSlot].cells, n, n) },
      }));
      setSolverResult(null);
      setCopiedToMatAns(false);
      setError(null);
    },
    [solveSlot]
  );

  const updateSolverCell = useCallback(
    (r: number, c: number, val: string) => {
      if (solveSlot === 'MatAns') return;
      setBank((prev) => ({
        ...prev,
        [solveSlot]: {
          ...prev[solveSlot],
          cells: prev[solveSlot].cells.map((row, ri) =>
            ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row
          ),
        },
      }));
      setSolverResult(null);
      setCopiedToMatAns(false);
      setError(null);
    },
    [solveSlot]
  );

  const fillSolverMatrix = useCallback(
    (identity: boolean) => {
      if (solveSlot === 'MatAns') return;
      const m = bank[solveSlot];
      setBank((prev) => ({
        ...prev,
        [solveSlot]: { ...prev[solveSlot], cells: createGrid(m.rows, m.cols, identity) },
      }));
      setSolverResult(null);
      setCopiedToMatAns(false);
      setError(null);
    },
    [solveSlot, bank]
  );

  const updateCell = (r: number, c: number, val: string) => {
    setBank((prev) => ({
      ...prev,
      [activeSlot]: {
        ...prev[activeSlot],
        cells: prev[activeSlot].cells.map((row, ri) =>
          ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row
        ),
      },
    }));
  };

  const fillIdentityOrZero = (identity: boolean) => {
    setBank((prev) => ({
      ...prev,
      [activeSlot]: {
        ...prev[activeSlot],
        cells: createGrid(prev[activeSlot].rows, prev[activeSlot].cols, identity),
      },
    }));
    setError(null);
  };

  const handleCellKeyDown = (e: React.KeyboardEvent, r: number, c: number) => {
    const m = bank[activeSlot];
    if (e.key === 'Enter') {
      e.preventDefault();
      let nr = r;
      let nc = c + 1;
      if (nc >= m.cols) {
        nc = 0;
        nr = (r + 1) % m.rows;
      }
      cellRefs.current[nr]?.[nc]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      openCalcScreen();
    }
  };

  // Register OPTN + Keypad bridge handlers with App.tsx
  useEffect(() => {
    if (!bridgeRef) return;
    const handleOptn = (action: MatrixOptnAction) => {
      if (action.type === 'DEFINE') openDefineWizard();
      else if (action.type === 'EDIT') openEditPicker();
      else if (action.type === 'SOLVE_AXB') openSolveScreen();
      else if (action.type === 'INSERT') insertCalcToken(action.token);
    };

    bridgeRef.current = {
      matrixOptn: handleOptn,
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
          setShowingMatAnsScreen(false);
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
        if (view === 'SOLVE') {
          runSolverOp('SOLVE');
          return true;
        }
        // In EDIT view, Enter advances to next cell (handled by activeInput or ignored)
        return false;
      },
      insert: (token: string) => {
        // When in CALC screen (even if input isn't focused), route keypad directly into expression
        if (view === 'CALC') {
          if (showingMatAnsScreen && calcResult?.kind === 'matrix') {
            insertCalcToken(token);
            return true;
          }
          // Let activeInput handle it if the expr input already has focus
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
        delete bridgeRef.current.matrixOptn;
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
    showingMatAnsScreen,
    openDefineWizard,
    openEditPicker,
    openSolveScreen,
    openCalcScreen,
    insertCalcToken,
    evaluateCalc,
    runSolverOp,
  ]);

  const current = bank[activeSlot];
  const solveMat = solveSlot === 'MatAns' ? matAns : bank[solveSlot];
  const solverFields = solveMat ? [
    ...solveMat.cells.flatMap((row,r)=>row.map((value,c)=>({
      value, apply:(fixed:string)=>updateSolverCell(r,c,fixed),
    }))),
    ...(solverInput.op==='SOLVE'?rhsVec.slice(0,solveMat.rows).map((value,i)=>({
      value,apply:(fixed:string)=>setRhsVec(prev=>prev.map((v,j)=>i===j?fixed:v)),
    })):[]),
  ] : [];
  const invalidCell = error && view === 'SOLVE' ? solverFields.find(({value})=>{
    try {parseCellToComplex(value,angleUnit);return false;}catch{return true;}
  }) : undefined;

  const renderSlotBadge = (slot: MatrixSlot) => {
    const m = bank[slot];
    return `${m.rows}×${m.cols}`;
  };

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* Top Mode Navigation Bar (Casio fx-991EX workflow tabs) */}
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-lab-deep/50">
        <div className="flex items-center gap-1 flex-wrap">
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
          <button
            type="button"
            onClick={openSolveScreen}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border transition-colors ${
              view === 'SOLVE'
                ? 'bg-lab-imag/25 text-lab-light border-lab-imag/60'
                : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
            }`}
          >
            {isComplexMode ? 'Phasor' : 'Ax=b'}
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
                  <Grid3X3 className="w-3.5 h-3.5 text-lab-ink" />
                  Define Matrix
                </span>
                <span className="text-[9.5px] text-lab-muted">Max 4×4</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SLOTS.map((slot, idx) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setDefineSlot(slot);
                      setDefineRows(null);
                    }}
                    className="flex items-center justify-between px-2.5 py-2 rounded bg-lab-bar hover:bg-lab-bar/40 border border-lab-border/60 text-lab-light cursor-pointer active:scale-95"
                  >
                    <span>
                      <span className="text-lab-ink mr-1.5">{idx + 1}:</span>
                      <span className="font-bold">{slot}</span>
                    </span>
                    <span className="text-[10px] text-lab-ink">
                      {renderSlotBadge(slot)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : defineRows === null ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-lab-soft">
                  {defineSlot}: Number of Rows?
                </span>
                <button
                  type="button"
                  onClick={() => setDefineSlot(null)}
                  className="text-[10px] text-lab-ink hover:text-lab-soft flex items-center gap-0.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DIMS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDefineRows(r)}
                    className={`py-2.5 rounded font-bold text-sm border cursor-pointer active:scale-95 ${
                      bank[defineSlot].rows === r
                        ? 'bg-lab-action-hover/25 border-lab-ink/70 text-lab-light'
                        : 'bg-lab-bar border-lab-border/60 text-lab-soft hover:bg-lab-bar/40'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-lab-soft">
                  {defineSlot} ({defineRows}×?): Number of Columns?
                </span>
                <button
                  type="button"
                  onClick={() => setDefineRows(null)}
                  className="text-[10px] text-lab-ink hover:text-lab-soft flex items-center gap-0.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DIMS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => finalizeDefine(defineSlot, defineRows, c)}
                    className={`py-2.5 rounded font-bold text-sm border cursor-pointer active:scale-95 ${
                      bank[defineSlot].cols === c
                        ? 'bg-lab-action-hover/25 border-lab-ink/70 text-lab-light'
                        : 'bg-lab-bar border-lab-border/60 text-lab-soft hover:bg-lab-bar/40'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-lab-deep/40 text-[9.5px] text-lab-muted">
            <span>
              {matAns ? `MatAns: ${matAns.rows}×${matAns.cols}` : 'MatAns: empty'}
            </span>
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
              Edit Matrix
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
                  {renderSlotBadge(slot)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ========================= VIEW: MATRIX EDITOR ========================= */}
      {view === 'EDIT' && (
        <div className="space-y-2">
          {/* Slot selector + editor actions */}
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              {SLOTS.map((slot) => {
                const isActive = activeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setActiveSlot(slot);
                      setStoMenuOpen(false);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                      isActive
                        ? 'bg-lab-action-hover/25 text-lab-light border-lab-ink/60'
                        : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
                    }`}
                  >
                    {slot.replace('Mat', '')}
                    <span className="ml-0.5 text-[8.5px] opacity-75">
                      {renderSlotBadge(slot)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setStoMenuOpen((v) => !v)}
                title="Copy matrix to another slot (STO)"
                className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer flex items-center gap-0.5 ${
                  stoMenuOpen
                    ? 'bg-lab-accent/25 text-lab-soft border-lab-accent/60'
                    : 'bg-lab-deep/70 text-lab-soft border-lab-deep/60 hover:text-lab-soft'
                }`}
              >
                <Copy className="w-2.5 h-2.5" /> STO
              </button>
              <button
                type="button"
                onClick={() => fillIdentityOrZero(true)}
                title="Fill Identity / Diag"
                className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-deep/70 text-lab-ink border border-lab-deep/60 hover:text-lab-soft cursor-pointer"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => fillIdentityOrZero(false)}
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
                  onClick={() => copyMatrixToSlot(current, dest)}
                  className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-light border border-lab-accent/40 cursor-pointer font-bold"
                >
                  {dest}
                </button>
              ))}
            </div>
          )}

          {/* Compact dim pill strip (1-4 × 1-4) */}
          <div className="flex items-center justify-between gap-2 bg-lab-bar px-2 py-1 rounded border border-lab-deep/50">
            <div className="flex items-center gap-1">
              <span className="text-[9.5px] text-lab-ink">R:</span>
              {DIMS.map((r) => (
                <button
                  key={`r-${r}`}
                  type="button"
                  onClick={() => finalizeDefine(activeSlot, r, current.cols)}
                  className={`w-4.5 h-4.5 rounded text-[10px] cursor-pointer ${
                    current.rows === r
                      ? 'bg-lab-action-hover/35 text-lab-light font-bold'
                      : 'bg-lab-deep/60 text-lab-ink hover:text-lab-soft'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-lab-muted">×</span>
            <div className="flex items-center gap-1">
              <span className="text-[9.5px] text-lab-ink">C:</span>
              {DIMS.map((c) => (
                <button
                  key={`c-${c}`}
                  type="button"
                  onClick={() => finalizeDefine(activeSlot, current.rows, c)}
                  className={`w-4.5 h-4.5 rounded text-[10px] cursor-pointer ${
                    current.cols === c
                      ? 'bg-lab-action-hover/35 text-lab-light font-bold'
                      : 'bg-lab-deep/60 text-lab-ink hover:text-lab-soft'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[9.5px] text-lab-ink flex items-center justify-between">
            <span>
              {activeSlot}= ({current.rows}×{current.cols}) · {isComplexMode ? 'Real / a+bi / r∠θ' : 'Real or a+bi / r∠θ'} ({angleUnit})
            </span>
          </div>

          {/* Bracketed Matrix Grid */}
          <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/50 overflow-x-auto">
            <div className="inline-flex items-stretch min-w-full">
              <div className="w-2 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-1 shrink-0" />
              <div
                className="grid gap-1 flex-1"
                style={{ gridTemplateColumns: `repeat(${current.cols}, minmax(44px, 1fr))` }}
              >
                {current.cells.map((row, r) =>
                  row.map((cell, c) => (
                    <input
                      key={`${activeSlot}-${r}-${c}`}
                      ref={(el) => {
                        if (!cellRefs.current[r]) cellRefs.current[r] = [];
                        cellRefs.current[r][c] = el;
                      }}
                      type="text"
                      value={cell}
                      onChange={(e) => updateCell(r, c, e.target.value)}
                      onKeyDown={(e) => handleCellKeyDown(e, r, c)}
                      onFocus={(e) => e.target.select()}
                      className="w-full px-1 py-1 text-center text-[11px] rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
                    />
                  ))
                )}
              </div>
              <div className="w-2 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-1 shrink-0" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCalcScreen(true)}
            className="w-full py-1.5 rounded bg-lab-base/25 hover:bg-lab-base/40 border border-lab-base/50 text-lab-light font-bold text-[10.5px] cursor-pointer"
          >
            AC → Switch to Matrix Calculation Screen
          </button>
        </div>
      )}

      {/* ========================= VIEW: CALCULATION SCREEN ========================= */}
      {view === 'CALC' && (
        <div className="space-y-2">
          {/* Expression Input Row */}
          <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/60 space-y-1.5">
            <div className="flex items-center justify-between text-[9.5px] text-lab-ink">
              <span>Matrix Calculation ({angleUnit})</span>
              <span>{matAns ? `MatAns: ${matAns.rows}×${matAns.cols}` : 'MatAns: —'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={exprInputRef}
                type="text"
                value={expr}
                onChange={(e) => {
                  setExpr(e.target.value);
                  setError(null);
                  setShowingMatAnsScreen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === '=') {
                    e.preventDefault();
                    evaluateCalc();
                  }
                }}
                placeholder="e.g. MatA × MatB, Det(MatA), MatA⁻¹"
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

          {/* Quick fx-991EX Matrix Token Chips */}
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
              onClick={() => insertCalcToken('MatAns')}
              className="px-1.5 py-0.5 rounded bg-lab-bar/40 hover:bg-lab-frame/60 text-lab-soft border border-lab-border/45 text-[10px] cursor-pointer"
            >
              MatAns
            </button>
            {[
              ['Det(', 'Det('],
              ['Trn(', 'Trn('],
              ['Identity(', 'Identity('],
              ['Abs(', 'Abs('],
              ...(isComplexMode ? [['CTrn(', 'CTrn(']] : []),
              ['⁻¹', '⁻¹'],
              ['²', '²'],
              ['³', '³'],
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
              evaluateMatrixExpression(fixed, bank, matAns, angleUnit);
              setExpr(fixed);
              setCalcResult(null);
              setShowingMatAnsScreen(false);
              setError(null);
            }} />
          </div>

          {/* Scalar Result (Det, scalar arithmetic, Abs(scalar)) */}
          {calcResult?.kind === 'scalar' && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/50 space-y-1">
              <div className="text-[10px] text-lab-ink">{lastExprLabel} =</div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="px-2 py-1 rounded bg-lab-deep/40 border border-lab-border/40 text-lab-light font-semibold overflow-x-auto whitespace-nowrap">
                  <span className="block text-[8.5px] text-lab-ink font-normal uppercase">Rect</span>
                  {calcResult.cell.rect}
                </div>
                <div className="px-2 py-1 rounded bg-lab-deep/30 border border-lab-border/40 text-lab-soft font-semibold overflow-x-auto whitespace-nowrap">
                  <span className="block text-[8.5px] text-lab-imag font-normal uppercase">Polar</span>
                  {calcResult.cell.polar}
                </div>
              </div>
            </div>
          )}

          {/* Matrix Result (MatAns= screen with bracketed grid + STO copy) */}
          {calcResult?.kind === 'matrix' && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/60 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-lab-ink font-bold truncate">
                  MatAns= ({calcResult.rows}×{calcResult.cols})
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
                  <span className="text-[9.5px] text-lab-soft">MatAns →</span>
                  {SLOTS.map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => copyMatrixToSlot(calcResult.stored, dest)}
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-accent/20 hover:bg-lab-accent/35 text-lab-light border border-lab-accent/40 cursor-pointer font-bold"
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto">
                <div className="inline-flex items-stretch min-w-full">
                  <div className="w-2 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-1 shrink-0" />
                  <div className="space-y-1 flex-1">
                    {calcResult.grid.map((row, r) => (
                      <div key={r} className="flex gap-1">
                        {row.map((cell, c) => (
                          <div
                            key={c}
                            className="flex-1 min-w-[52px] px-1 py-1 rounded bg-lab-deep/50 border border-lab-deep/50 text-center"
                          >
                            <div className="text-lab-light text-[10.5px] font-semibold whitespace-nowrap">
                              {cell.rect}
                            </div>
                            {(isComplexMode || calcResult.hasComplex || cell.isComplex) && (
                              <div className="text-lab-soft text-[9px] whitespace-nowrap">
                                {cell.polar}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="w-2 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-1 shrink-0" />
                </div>
              </div>
              <div className="text-[9px] text-lab-muted">
                Saved to MatAns · press +, −, ×, ÷, ⁻¹, ², ³ to chain
              </div>
            </div>
          )}
          {calcResult && !error && <StepsDrawer {...derivation} mode={calculationMode}
            result={calcResult.kind === 'matrix' ? JSON.stringify(calcResult.stored.cells) : calcResult.cell.rect} />}
        </div>
      )}

      {/* ========================= VIEW: COMPLEX MATRIX / PHASOR SOLVER ========================= */}
      {view === 'SOLVE' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-lab-soft">
              {isComplexMode ? 'Complex Matrix / Phasor Solver' : 'Linear Solver (Ax = b)'}
            </span>
            <span className="text-[9.5px] text-lab-ink">
              {angleUnit} · MatAns {matAns ? `${matAns.rows}×${matAns.cols}` : '—'}
            </span>
          </div>

          {/* Choose coefficient matrix A */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[9.5px] text-lab-ink">A =</span>
            {([...SLOTS, ...(matAns ? (['MatAns'] as const) : [])] as MatrixVarName[]).map((slot) => {
              const m = slot === 'MatAns' ? matAns : bank[slot];
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setSolveSlot(slot);
                    setSolverResult(null);
                    setCopiedToMatAns(false);
                    setError(null);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer ${
                    solveSlot === slot
                      ? 'bg-lab-imag/25 text-lab-light border-lab-imag/60 font-bold'
                      : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
                  }`}
                >
                  {slot}
                  {m ? `(${m.rows}×${m.cols})` : ''}
                </button>
              );
            })}
          </div>

          {solveMat && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-[9.5px] text-lab-ink">Size:</span>
                  {([2, 3, 4] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={solveSlot === 'MatAns'}
                      onClick={() => resizeSolverMatrix(n)}
                      className={`px-1.5 py-0.5 rounded text-[9.5px] border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        solveMat.rows === n && solveMat.cols === n
                          ? 'bg-lab-base/25 text-lab-light border-lab-base/60 font-bold'
                          : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
                      }`}
                    >
                      {n}×{n}
                    </button>
                  ))}
                </div>
                {solveSlot !== 'MatAns' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => fillSolverMatrix(true)}
                      title="Fill identity"
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-deep/70 text-lab-ink border border-lab-deep/60 hover:text-lab-soft cursor-pointer"
                    >
                      I
                    </button>
                    <button
                      type="button"
                      onClick={() => fillSolverMatrix(false)}
                      title="Fill zeros"
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-deep/70 text-lab-alpha border border-lab-deep/60 hover:text-lab-soft cursor-pointer"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(solveSlot)}
                      className="px-1.5 py-0.5 rounded text-[9.5px] bg-lab-deep/70 text-lab-soft border border-lab-border/60 hover:bg-lab-bar/60 cursor-pointer"
                    >
                      Full Edit
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-stretch gap-2 bg-lab-deep p-2 rounded-lg border border-lab-border/50 overflow-x-auto">
                <div className="flex-1 min-w-0">
                  <div className="text-[9.5px] text-lab-ink mb-0.5">
                    {solveSlot} ({solveMat.rows}×{solveMat.cols})
                  </div>
                  <div className="inline-flex items-stretch min-w-full">
                    <div className="w-1.5 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-1 shrink-0" />
                    <div
                      className="grid gap-1 flex-1"
                      style={{ gridTemplateColumns: `repeat(${solveMat.cols}, minmax(38px, 1fr))` }}
                    >
                      {solveMat.cells.map((row, r) =>
                        row.map((cell, c) => (
                          <input
                            key={`a-${r}-${c}`}
                            type="text"
                            value={cell}
                            readOnly={solveSlot === 'MatAns'}
                            onChange={(e) => updateSolverCell(r, c, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                runSolverOp('SOLVE');
                              }
                            }}
                            className="w-full px-1 py-1 text-center text-[10.5px] rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none focus:border-lab-ink"
                          />
                        ))
                      )}
                    </div>
                    <div className="w-1.5 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-1 shrink-0" />
                  </div>
                </div>

                <div className="w-[84px] shrink-0">
                  <div className="text-[9.5px] text-lab-imag mb-0.5 text-center">
                    b ({solveMat.rows}×1)
                  </div>
                  <div className="inline-flex items-stretch min-w-full">
                    <div className="w-1.5 border-l-2 border-t-2 border-b-2 border-lab-imag/70 rounded-l-sm mr-1 shrink-0" />
                    <div className="grid gap-1 flex-1">
                      {rhsVec.slice(0, solveMat.rows).map((val, r) => (
                        <input
                          key={`rhs-${r}`}
                          type="text"
                          value={val}
                          onChange={(e) => {
                            setRhsVec((prev) => prev.map((v, idx) => (idx === r ? e.target.value : v)));
                            setError(null);
                            setSolverResult(null);
                          }}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              runSolverOp('SOLVE');
                            }
                          }}
                          className="w-full px-1 py-1 text-center text-[10.5px] rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none focus:border-lab-imag"
                        />
                      ))}
                    </div>
                    <div className="w-1.5 border-r-2 border-t-2 border-b-2 border-lab-imag/70 rounded-r-sm ml-1 shrink-0" />
                  </div>
                </div>
              </div>
              <div className="text-[9px] text-lab-muted">
                Cells: real, 3+4i, 3+j4, 10∠-30, 10&lt;30° ({angleUnit})
              </div>
            </div>
          )}

          {/* mathjs actions */}
          <div className="flex flex-wrap gap-1">
            {([
              ['SOLVE', 'Solve Ax=b', 'bg-lab-action/80 hover:bg-lab-action-hover text-lab-light'],
              ['DET', 'Det(A)', 'bg-lab-bar/50 hover:bg-lab-frame/60 text-lab-light border border-lab-border/50'],
              ['INV', 'Inv(A)', 'bg-lab-bar/50 hover:bg-lab-frame/60 text-lab-light border border-lab-border/50'],
              ['TRN', 'Transpose', 'bg-lab-bar/50 hover:bg-lab-frame/60 text-lab-light border border-lab-border/50'],
            ] as [SolverOp, string, string][]).map(([op, label, cls]) => (
              <button
                key={op}
                type="button"
                onClick={() => runSolverOp(op)}
                className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${cls}`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              disabled={!solverResult}
              onClick={copySolverResultToMatAns}
              title="Copy displayed result to MatAns"
              className="flex items-center gap-0.5 px-2 py-1 rounded text-[10px] font-bold bg-lab-bar/50 hover:bg-lab-frame/60 text-lab-light border border-lab-border/50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Copy className="w-2.5 h-2.5" /> MatAns
            </button>
          </div>

          <div className="text-lab-soft text-[11px] empty:hidden">
            {error}
            <FixPill mode={calculationMode+' cell '+angleUnit}
              error={error && /syntax|math/i.test(error)?error:null}
              expression={invalidCell?.value ?? solverInput.expression}
              onApply={fixed=>{
                if (!invalidCell) throw new Error('A singular matrix needs different coefficients. No values were changed.');
                if (!safeScalarExpression(fixed)) throw new Error('No safe correction was found.');
                parseCellToComplex(fixed,angleUnit);
                invalidCell.apply(fixed);
                setError(null);
                return solverInput.expression;
              }}/>
          </div>
          {copiedToMatAns && !error && (
            <div className="px-2 py-1 rounded bg-lab-deep/35 border border-lab-border/40 text-lab-soft text-[10px]">
              Copied to MatAns ({solverResult?.stored.rows}×{solverResult?.stored.cols})
            </div>
          )}

          {/* Solution x: Rectangular + Polar side-by-side for every element */}
          {solverResult?.op === 'SOLVE' && solverResult.vector && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/50 space-y-1">
              <div className="text-[10px] text-lab-ink font-bold">
                Solution x ({solverResult.label})
              </div>
              <div className="grid grid-cols-[24px_1fr_1fr] gap-1.5 text-[9px] uppercase tracking-wide">
                <span />
                <span className="text-lab-ink">Rectangular (a + bi)</span>
                <span className="text-lab-imag">Polar (r ∠ θ{angleUnit === 'DEG' ? '°' : ' rad'})</span>
              </div>
              {solverResult.vector.map((entry, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[24px_1fr_1fr] items-center gap-1.5 text-[10.5px]"
                >
                  <span className="text-lab-ink font-bold">{SUBSCRIPTS[idx] ?? `x${idx + 1}`}</span>
                  <div className="px-1.5 py-0.5 rounded bg-lab-deep/40 border border-lab-border/40 text-lab-light truncate">
                    {entry.rect}
                  </div>
                  <div className="px-1.5 py-0.5 rounded bg-lab-deep/30 border border-lab-border/40 text-lab-soft truncate">
                    {entry.polar}
                  </div>
                </div>
              ))}
              {isComplexMode && !error && <PhasorToggle title="Solution x" button="Phasor Plot"
                phasors={solverResult.vector.map(({ real, imag }, i) => ({
                  label: SUBSCRIPTS[i] ?? `x${i + 1}`, real, imag,
                }))} />}
            </div>
          )}

          {/* Determinant scalar: Rectangular + Polar */}
          {solverResult?.op === 'DET' && solverResult.cell && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/50 space-y-1">
              <div className="text-[10px] text-lab-ink font-bold">{solverResult.label} =</div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="px-2 py-1 rounded bg-lab-deep/40 border border-lab-border/40 text-lab-light font-semibold overflow-x-auto whitespace-nowrap">
                  <span className="block text-[8.5px] text-lab-ink font-normal uppercase">Rect</span>
                  {solverResult.cell.rect}
                </div>
                <div className="px-2 py-1 rounded bg-lab-deep/30 border border-lab-border/40 text-lab-soft font-semibold overflow-x-auto whitespace-nowrap">
                  <span className="block text-[8.5px] text-lab-imag font-normal uppercase">Polar</span>
                  {solverResult.cell.polar}
                </div>
              </div>
            </div>
          )}

          {/* Inverse / Transpose matrix: Rect + Polar per cell */}
          {(solverResult?.op === 'INV' || solverResult?.op === 'TRN') && solverResult.grid && (
            <div className="p-2 rounded bg-lab-deep border border-lab-border/50 space-y-1.5">
              <div className="text-[10px] text-lab-ink font-bold">{solverResult.label} =</div>
              <div className="overflow-x-auto">
                <div className="inline-flex items-stretch min-w-full">
                  <div className="w-1.5 border-l-2 border-t-2 border-b-2 border-lab-ink/70 rounded-l-sm mr-1 shrink-0" />
                  <div className="space-y-1 flex-1">
                    {solverResult.grid.map((row, r) => (
                      <div key={r} className="flex gap-1">
                        {row.map((cell, c) => (
                          <div
                            key={c}
                            className="flex-1 min-w-[54px] px-1 py-1 rounded bg-lab-deep/50 border border-lab-deep/50 text-center"
                          >
                            <div className="text-lab-light text-[10.5px] font-semibold whitespace-nowrap">
                              {cell.rect}
                            </div>
                            <div className="text-lab-soft text-[9px] whitespace-nowrap">
                              {cell.polar}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="w-1.5 border-r-2 border-t-2 border-b-2 border-lab-ink/70 rounded-r-sm ml-1 shrink-0" />
                </div>
              </div>
            </div>
          )}
          {solverResult && !error && <StepsDrawer mode={calculationMode}
            expression={solverInput.expression} angleUnit={solverInput.angleUnit}
            result={solverResult.label+' = '+JSON.stringify(solverResult.stored.cells)}/>}
        </div>
      )}
    </div>
  );
};
