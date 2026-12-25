import React, { useEffect } from 'react';
import { X, ArrowRight } from 'lucide-react';
import type { BaseNOptnAction } from '../engine/baseNEngine';
import type { MatrixOptnAction, VectorOptnAction } from '../engine/matrixVectorEngine';
import type { CalcMode } from '../engine/types';

interface OptnOverlayProps {
  mode: CalcMode;
  onInsert: (token: string) => void;
  onMatrixOptn?: (action: MatrixOptnAction) => void;
  onVectorOptn?: (action: VectorOptnAction) => void;
  onBaseNOptn?: (action: BaseNOptnAction) => void;
  onOpenUnitBar: () => void;
  onClose: () => void;
}

interface OptnSection {
  title: string;
  items: { label: string; insert: string; note?: string }[];
}

const MATRIX_OPTN_ITEMS: { num: string; label: string; note?: string; action: MatrixOptnAction }[] = [
  { num: '1', label: 'Define Matrix', note: 'Set slot & size (1–4 × 1–4)', action: { type: 'DEFINE' } },
  { num: '2', label: 'Edit Matrix', note: 'Edit stored elements', action: { type: 'EDIT' } },
  { num: '3', label: 'MatA', action: { type: 'INSERT', token: 'MatA' } },
  { num: '4', label: 'MatB', action: { type: 'INSERT', token: 'MatB' } },
  { num: '5', label: 'MatC', action: { type: 'INSERT', token: 'MatC' } },
  { num: '6', label: 'MatD', action: { type: 'INSERT', token: 'MatD' } },
  { num: '7', label: 'MatAns', action: { type: 'INSERT', token: 'MatAns' } },
  { num: '8', label: 'Determinant (Det)', action: { type: 'INSERT', token: 'Det(' } },
  { num: '9', label: 'Transposition (Trn)', action: { type: 'INSERT', token: 'Trn(' } },
  { num: '10', label: 'Identity', action: { type: 'INSERT', token: 'Identity(' } },
  { num: '11', label: 'Solve Ax = b', note: 'Phasor / linear solver', action: { type: 'SOLVE_AXB' } },
];

const VECTOR_OPTN_ITEMS: { num: string; label: string; note?: string; action: VectorOptnAction }[] = [
  { num: '1', label: 'Define Vector', note: 'Set slot & dim (2D / 3D)', action: { type: 'DEFINE' } },
  { num: '2', label: 'Edit Vector', note: 'Edit stored components', action: { type: 'EDIT' } },
  { num: '3', label: 'VctA', action: { type: 'INSERT', token: 'VctA' } },
  { num: '4', label: 'VctB', action: { type: 'INSERT', token: 'VctB' } },
  { num: '5', label: 'VctC', action: { type: 'INSERT', token: 'VctC' } },
  { num: '6', label: 'VctD', action: { type: 'INSERT', token: 'VctD' } },
  { num: '7', label: 'VctAns', action: { type: 'INSERT', token: 'VctAns' } },
  { num: '8', label: 'Dot Product', action: { type: 'INSERT', token: ' · ' } },
  { num: '9', label: 'Angle', action: { type: 'INSERT', token: 'Angle(' } },
  { num: '10', label: 'Unit Vector', action: { type: 'INSERT', token: 'UnitV(' } },
];

const COMPLEX_OPTN_ITEMS: { num: string; label: string; insert: string; note?: string; kind?: 'format' }[] = [
  { num: '1', label: 'Argument (Arg)', insert: 'Arg(', note: 'Phase angle θ' },
  { num: '2', label: 'Conjugate (Conjg)', insert: 'Conjg(', note: 'Complex conjugate a − bi' },
  { num: '3', label: 'Real Part (ReP)', insert: 'ReP(', note: 'Extract real part a' },
  { num: '4', label: 'Imaginary Part (ImP)', insert: 'ImP(', note: 'Extract imaginary part b' },
  { num: '5', label: '▸ r∠θ', insert: '▸r∠θ', note: 'Display result in Polar form', kind: 'format' },
  { num: '6', label: '▸ a+bi', insert: '▸a+bi', note: 'Display result in Rectangular form', kind: 'format' },
];

const COMPLEX_QUICK_ITEMS: { label: string; insert: string; note?: string }[] = [
  { label: 'Abs(', insert: 'Abs(', note: 'Magnitude |z|' },
  { label: '∠', insert: '∠', note: 'Phasor symbol' },
  { label: 'i', insert: 'i', note: 'Imaginary unit' },
  { label: 'x²', insert: '²' },
];

const CALCULATE_SECTIONS: OptnSection[] = [
  {
    title: 'Number & Combinatorics',
    items: [
      { label: 'Abs(', insert: 'abs(' },
      { label: 'nCr(', insert: 'nCr(' },
      { label: 'nPr(', insert: 'nPr(' },
      { label: 'x!', insert: '!' },
      { label: 'gcd(', insert: 'gcd(' },
      { label: 'lcm(', insert: 'lcm(' },
      { label: 'mod(', insert: 'mod(' },
      { label: 'round(', insert: 'round(' },
    ],
  },
  {
    title: 'Complex & Calculus',
    items: [
      { label: '∠', insert: '∠' },
      { label: 'i', insert: 'i' },
      { label: 'arg(', insert: 'arg(' },
      { label: 'conj(', insert: 'conj(' },
      { label: '∫(x²,0,1)', insert: '∫(x^2, 0, 1)' },
      { label: 'd/dx(x²,1)', insert: 'd/dx(x^2, 1)' },
      { label: 'Σ(x,1,10)', insert: 'Σ(x, 1, 10)' },
      { label: 'log(x,b)', insert: 'log(' },
    ],
  },
  {
    title: 'Hyperbolic',
    items: [
      { label: 'sinh(', insert: 'sinh(' },
      { label: 'cosh(', insert: 'cosh(' },
      { label: 'tanh(', insert: 'tanh(' },
      { label: 'asinh(', insert: 'asinh(' },
      { label: 'acosh(', insert: 'acosh(' },
      { label: 'atanh(', insert: 'atanh(' },
    ],
  },
];

const BASE_N_LOGIC_ITEMS: { num: string; label: string; note: string; token: string }[] = [
  { num: '1', label: 'and', note: 'Bitwise AND', token: ' and ' },
  { num: '2', label: 'or', note: 'Bitwise OR', token: ' or ' },
  { num: '3', label: 'xor', note: 'Bitwise XOR', token: ' xor ' },
  { num: '4', label: 'xnor', note: 'Bitwise XNOR', token: ' xnor ' },
  { num: '5', label: 'Not(', note: 'Bitwise complement', token: 'Not(' },
  { num: '6', label: 'Neg(', note: "Two's complement negation", token: 'Neg(' },
];

const BASE_N_PREFIX_ITEMS: { num: string; label: string; note: string; token: string }[] = [
  { num: '7', label: 'd (Decimal)', note: 'Decimal literal prefix', token: 'd' },
  { num: '8', label: 'h (Hex)', note: 'Hexadecimal literal prefix', token: 'h' },
  { num: '9', label: 'b (Binary)', note: 'Binary literal prefix', token: 'b' },
  { num: '0', label: 'o (Octal)', note: 'Octal literal prefix', token: 'o' },
];

const BASE_N_ALL_ITEMS = [...BASE_N_LOGIC_ITEMS, ...BASE_N_PREFIX_ITEMS];

const MODE_HINTS: Partial<Record<CalcMode, { heading: string; tips: string[] }>> = {
  STATISTICS: {
    heading: 'Statistics & Regressions',
    tips: [
      'Switch to 2-Var & Reg to choose LINEAR, QUAD, LOG, EXP, PWR, or INV models.',
      '1-Var automatically computes n, x̄, Σx, σx, sx, Q1, Med, Q3, min/max.',
    ],
  },
};

export const OptnOverlay: React.FC<OptnOverlayProps> = ({
  mode,
  onInsert,
  onMatrixOptn,
  onVectorOptn,
  onBaseNOptn,
  onOpenUnitBar,
  onClose,
}) => {
  const isMatrix = mode === 'MATRIX' || mode === 'COMPLEX_MATRIX';
  const isVector = mode === 'VECTOR';
  const isComplex = mode === 'COMPLEX';
  const isBaseN = mode === 'BASE_N';
  const hint = MODE_HINTS[mode];
  const sections = CALCULATE_SECTIONS;

  // Support fx-991EX number key shortcuts inside Matrix, Vector, Complex, and Base-N OPTN menus
  useEffect(() => {
    if (!isMatrix && !isVector && !isComplex && !isBaseN) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        if (isMatrix) {
          const item = MATRIX_OPTN_ITEMS.find((it) => it.num === e.key);
          if (item && onMatrixOptn) {
            e.preventDefault();
            onMatrixOptn(item.action);
            onClose();
          }
        } else if (isVector) {
          const item = VECTOR_OPTN_ITEMS.find((it) => it.num === e.key);
          if (item && onVectorOptn) {
            e.preventDefault();
            onVectorOptn(item.action);
            onClose();
          }
        } else if (isComplex) {
          const item = COMPLEX_OPTN_ITEMS.find((it) => it.num === e.key);
          if (item) {
            e.preventDefault();
            onInsert(item.insert);
            onClose();
          }
        } else if (isBaseN) {
          const item = BASE_N_ALL_ITEMS.find((it) => it.num === e.key);
          if (item && onBaseNOptn) {
            e.preventDefault();
            onBaseNOptn({ type: 'INSERT', token: item.token });
            onClose();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMatrix, isVector, isComplex, isBaseN, onMatrixOptn, onVectorOptn, onBaseNOptn, onInsert, onClose]);

  return (
    <div className="absolute inset-0 z-30 bg-[#08100d]/95 backdrop-blur-sm p-3 flex flex-col rounded-xl border border-emerald-700/40 overflow-y-auto">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-teal-300">
          OPTN —{' '}
          {isMatrix
            ? mode === 'COMPLEX_MATRIX'
              ? 'Complex Matrix'
              : 'Matrix Menu'
            : isVector
              ? 'Vector Menu'
              : isBaseN
                ? 'Base-N Menu'
                : mode === 'COMPLEX'
                  ? 'Complex Ops'
                  : mode === 'CALCULATE'
                    ? 'Math Functions'
                    : `${mode.replace('_', ' ')} Help`}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isMatrix ? (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1.5 font-mono">
            {MATRIX_OPTN_ITEMS.map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  onMatrixOptn?.(item.action);
                  onClose();
                }}
                title={item.note}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-left cursor-pointer active:scale-95 transition-colors ${
                  item.num === '11'
                    ? 'col-span-2 bg-violet-950/35 hover:bg-violet-900/45 border-violet-600/50 text-violet-100'
                    : item.num === '1' || item.num === '2'
                      ? 'bg-emerald-950/60 hover:bg-emerald-900/55 border-emerald-600/50 text-emerald-100'
                      : 'bg-[#0f1c17] hover:bg-emerald-800/45 border-emerald-800/55 text-emerald-100'
                }`}
              >
                <span className="text-[10px] font-bold text-emerald-400 shrink-0 w-4">
                  {item.num}:
                </span>
                <span className="text-[10.5px] font-semibold truncate">{item.label}</span>
              </button>
            ))}
          </div>
          <div className="pt-1 text-[9.5px] font-mono text-emerald-600">
            Keys 1–9 work directly · SHIFT+( for Abs( · AC switches to Calc
          </div>
        </div>
      ) : isVector ? (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1.5 font-mono">
            {VECTOR_OPTN_ITEMS.map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  onVectorOptn?.(item.action);
                  onClose();
                }}
                title={item.note}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-left cursor-pointer active:scale-95 transition-colors ${
                  item.num === '1' || item.num === '2'
                    ? 'bg-emerald-950/60 hover:bg-emerald-900/55 border-emerald-600/50 text-emerald-100'
                    : 'bg-[#0f1c17] hover:bg-emerald-800/45 border-emerald-800/55 text-emerald-100'
                }`}
              >
                <span className="text-[10px] font-bold text-emerald-400 shrink-0 w-4">
                  {item.num}:
                </span>
                <span className="text-[10.5px] font-semibold truncate">{item.label}</span>
              </button>
            ))}
          </div>
          <div className="pt-1 text-[9.5px] font-mono text-emerald-600">
            Keys 1–9 work directly · × for cross product · SHIFT+( for Abs(
          </div>
        </div>
      ) : isBaseN ? (
        <div className="space-y-2 font-mono">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-emerald-500 mb-1">
              Bitwise Logic (32-bit Two&apos;s Complement)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BASE_N_LOGIC_ITEMS.map((item) => (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    onBaseNOptn?.({ type: 'INSERT', token: item.token });
                    onClose();
                  }}
                  title={item.note}
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#0f1c17] hover:bg-emerald-800/45 border border-emerald-700/55 text-emerald-100 text-left cursor-pointer active:scale-95"
                >
                  <span className="text-[10px] font-bold text-emerald-400 shrink-0 w-4">
                    {item.num}:
                  </span>
                  <span className="text-[10.5px] font-semibold truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-amber-400/90 mb-1">
              Mixed-Base Input Prefixes
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BASE_N_PREFIX_ITEMS.map((item) => (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    onBaseNOptn?.({ type: 'INSERT', token: item.token });
                    onClose();
                  }}
                  title={item.note}
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-amber-950/25 hover:bg-amber-900/40 border border-amber-700/50 text-amber-100 text-left cursor-pointer active:scale-95"
                >
                  <span className="text-[10px] font-bold text-amber-400 shrink-0 w-4">
                    {item.num}:
                  </span>
                  <span className="text-[10.5px] font-semibold truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="text-[9.5px] text-emerald-600">
            Keys 0–9 insert directly · x²=DEC · xⁿ=HEX · log=BIN · ln=OCT
          </div>
        </div>
      ) : isComplex ? (
        <div className="space-y-2 font-mono">
          <div className="grid grid-cols-2 gap-1.5">
            {COMPLEX_OPTN_ITEMS.map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  onInsert(item.insert);
                  onClose();
                }}
                title={item.note}
                className={`flex items-center gap-1.5 px-2 py-2 rounded border text-left cursor-pointer active:scale-95 transition-colors ${
                  item.kind === 'format'
                    ? 'bg-violet-950/35 hover:bg-violet-900/45 border-violet-600/50 text-violet-100'
                    : 'bg-[#0f1c17] hover:bg-emerald-800/45 border-emerald-700/55 text-emerald-100'
                }`}
              >
                <span
                  className={`text-[10px] font-bold shrink-0 w-4 ${
                    item.kind === 'format' ? 'text-violet-400' : 'text-emerald-400'
                  }`}
                >
                  {item.num}:
                </span>
                <span className="text-[10.5px] font-semibold truncate">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {COMPLEX_QUICK_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  onInsert(item.insert);
                  onClose();
                }}
                title={item.note}
                className="px-1.5 py-1.5 rounded bg-[#0c1612] hover:bg-emerald-800/40 border border-emerald-900/60 text-teal-200 text-[10px] cursor-pointer active:scale-95"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="text-[9.5px] text-emerald-600">
            Keys 1–6 insert directly · Rect & Polar always shown side-by-side
          </div>
        </div>
      ) : hint ? (
        <div className="space-y-2 text-xs font-mono text-emerald-100/90">
          <div className="text-[11px] font-bold text-emerald-400">{hint.heading}</div>
          <ul className="space-y-1.5 list-disc list-inside text-[11px] text-emerald-200/85">
            {hint.tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onOpenUnitBar}
            className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-teal-900/40 hover:bg-teal-800/50 border border-teal-600/50 text-teal-200 text-[11px] cursor-pointer"
          >
            <span>Open Quick Unit Chip Bar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sections.map((sec) => (
            <div key={sec.title}>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 mb-1">
                {sec.title}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {sec.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      onInsert(item.insert);
                      onClose();
                    }}
                    title={item.note}
                    className="px-1.5 py-1.5 rounded bg-[#0f1c17] hover:bg-emerald-800/40 border border-emerald-800/50 text-emerald-100 text-[10px] font-mono cursor-pointer active:scale-95 truncate"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={onOpenUnitBar}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-teal-900/35 hover:bg-teal-800/50 border border-teal-600/45 text-teal-200 text-[11px] font-mono cursor-pointer"
          >
            <span>Quick Unit Chip Bar (SHIFT + OPTN)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
