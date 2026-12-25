import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface KeypadProps {
  shiftActive: boolean;
  alphaActive: boolean;
  onToggleShift: () => void;
  onToggleAlpha: () => void;
  onInsert: (token: string) => void;
  onAction: (
    action:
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
  ) => void;
}

interface SciKeyDef {
  main: string;
  shift?: string;
  alpha?: string;
  alphaColor?: 'red' | 'blue' | 'purple';
  onPress: () => void;
  onShift?: () => void;
  onAlpha?: () => void;
  accent?: 'normal' | 'utility';
}

export const Keypad: React.FC<KeypadProps> = ({
  shiftActive,
  alphaActive,
  onToggleShift,
  onToggleAlpha,
  onInsert,
  onAction,
}) => {
  const triggerKey = (def: SciKeyDef) => {
    if (shiftActive && def.onShift) {
      def.onShift();
      return;
    }
    if (alphaActive && def.onAlpha) {
      def.onAlpha();
      return;
    }
    def.onPress();
  };

  const alphaTextColor = (c?: 'red' | 'blue' | 'purple') => {
    if (c === 'blue') return 'text-sky-400';
    if (c === 'purple') return 'text-violet-400';
    return 'text-rose-400';
  };

  // Exact 6x3 lower scientific rows matching Casio fx-991EX photo
  const sciGridKeys: SciKeyDef[] = [
    // Row 2 (6 keys)
    {
      main: 'a/b',
      shift: 'a b/c',
      onPress: () => onInsert('/'),
      onShift: () => onInsert('/'),
    },
    {
      main: '√',
      shift: '∛',
      onPress: () => onInsert('√('),
      onShift: () => onInsert('∛('),
    },
    {
      main: 'x²',
      shift: 'x³',
      alpha: 'DEC',
      alphaColor: 'blue',
      onPress: () => onInsert('²'),
      onShift: () => onInsert('³'),
    },
    {
      main: 'xⁿ',
      shift: 'ⁿ√',
      alpha: 'HEX',
      alphaColor: 'blue',
      onPress: () => onInsert('^('),
      onShift: () => onInsert('^(1/'),
    },
    {
      main: 'log',
      shift: '10ˣ',
      alpha: 'BIN',
      alphaColor: 'blue',
      onPress: () => onInsert('log('),
      onShift: () => onInsert('10^('),
    },
    {
      main: 'ln',
      shift: 'eˣ',
      alpha: 'OCT',
      alphaColor: 'blue',
      onPress: () => onInsert('ln('),
      onShift: () => onInsert('e^('),
    },

    // Row 3 (6 keys)
    {
      main: '(−)',
      shift: 'logₐb',
      alpha: 'A',
      onPress: () => onInsert('−'),
      onShift: () => onInsert('log('),
      onAlpha: () => onInsert('A'),
    },
    {
      main: '° \' "',
      shift: 'FACT',
      alpha: 'B',
      onPress: () => onInsert('°'),
      onShift: () => onInsert('!'),
      onAlpha: () => onInsert('B'),
    },
    {
      main: 'x⁻¹',
      shift: 'x!',
      alpha: 'C',
      onPress: () => onInsert('⁻¹'),
      onShift: () => onInsert('!'),
      onAlpha: () => onInsert('C'),
    },
    {
      main: 'sin',
      shift: 'sin⁻¹',
      alpha: 'D',
      onPress: () => onInsert('sin('),
      onShift: () => onInsert('asin('),
      onAlpha: () => onInsert('D'),
    },
    {
      main: 'cos',
      shift: 'cos⁻¹',
      alpha: 'E',
      onPress: () => onInsert('cos('),
      onShift: () => onInsert('acos('),
      onAlpha: () => onInsert('E'),
    },
    {
      main: 'tan',
      shift: 'tan⁻¹',
      alpha: 'F',
      onPress: () => onInsert('tan('),
      onShift: () => onInsert('atan('),
      onAlpha: () => onInsert('F'),
    },

    // Row 4 (6 keys)
    {
      main: 'STO',
      shift: 'RCL',
      onPress: () => onAction('STO'),
      onShift: () => onAction('RCL'),
    },
    {
      main: 'ENG',
      shift: '∠',
      alpha: 'i',
      alphaColor: 'purple',
      onPress: () => onAction('ENG'),
      onShift: () => onInsert('∠'),
      onAlpha: () => onInsert('i'),
    },
    {
      main: '(',
      shift: 'Abs',
      onPress: () => onInsert('('),
      onShift: () => onInsert('abs('),
    },
    {
      main: ')',
      shift: ',',
      alpha: 'x',
      onPress: () => onInsert(')'),
      onShift: () => onInsert(', '),
      onAlpha: () => onInsert('x'),
    },
    {
      main: 'S⇔D',
      shift: 'a/b⇔d/c',
      alpha: 'y',
      onPress: () => onAction('SD'),
      onShift: () => onAction('SD'),
      onAlpha: () => onInsert('y'),
    },
    {
      main: 'M+',
      shift: 'M−',
      alpha: 'M',
      onPress: () => onAction('M_PLUS'),
      onShift: () => onAction('M_MINUS'),
      onAlpha: () => onInsert('M'),
    },
  ];

  const baseKeyClass =
    'calc-key select-none cursor-pointer transition-all duration-75 active:translate-y-[1px] active:brightness-90 flex flex-col items-center justify-center rounded-lg border';

  const renderSciKey = (k: SciKeyDef) => (
    <button
      key={k.main}
      type="button"
      onClick={() => triggerKey(k)}
      className={`${baseKeyClass} py-1 px-1 min-h-[40px] shadow-sm ${
        k.accent === 'utility'
          ? 'bg-[#1a1f28] hover:bg-[#232a36] border-slate-700/80 text-sky-200'
          : 'bg-[#161920] hover:bg-[#20242e] border-slate-800 text-slate-100'
      }`}
    >
      <div className="w-full flex justify-between items-center px-0.5 text-[8.5px] font-mono leading-none mb-0.5 min-h-[10px]">
        <span className="text-amber-400 truncate">{k.shift ?? ''}</span>
        <span className={`${alphaTextColor(k.alphaColor)} truncate`}>{k.alpha ?? ''}</span>
      </div>
      <span className="text-[11px] font-semibold tracking-tight leading-none">{k.main}</span>
    </button>
  );

  return (
    <div
      className="flex flex-col gap-2 select-none"
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* Top Control Section: SHIFT, ALPHA | D-PAD | MENU/SETUP, ON/AC */}
      <div className="grid grid-cols-6 items-start gap-1.5">
        {/* Left column: SHIFT + OPTN */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onToggleShift}
            className={`${baseKeyClass} h-9 text-[10px] font-bold tracking-wider ${
              shiftActive
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                : 'bg-[#1a1d24] text-amber-400 border-slate-700/80 hover:bg-[#232730]'
            }`}
          >
            SHIFT
          </button>
          {renderSciKey({
            main: 'OPTN',
            shift: 'UNIT',
            onPress: () => onAction('OPTN'),
            onShift: () => onAction('UNIT'),
            accent: 'utility',
          })}
        </div>

        {/* 2nd column: ALPHA + CALC */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onToggleAlpha}
            className={`${baseKeyClass} h-9 text-[10px] font-bold tracking-wider ${
              alphaActive
                ? 'bg-rose-500 text-white border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.4)]'
                : 'bg-[#1a1d24] text-rose-400 border-slate-700/80 hover:bg-[#232730]'
            }`}
          >
            ALPHA
          </button>
          {renderSciKey({
            main: 'CALC',
            shift: 'SOLVE',
            alpha: '=',
            onPress: () => onAction('CALC'),
            onShift: () => onAction('SOLVE'),
            onAlpha: () => onInsert('='),
            accent: 'utility',
          })}
        </div>

        {/* Center 2 columns: Ergonomic D-Pad */}
        <div className="col-span-2 flex items-center justify-center pt-0.5">
          <div className="grid grid-cols-3 grid-rows-3 gap-0.5 w-full max-w-[120px] h-[78px] p-1 rounded-2xl bg-[#13161c] border border-slate-800/80 shadow-inner">
            <div />
            <button
              type="button"
              onClick={() => onAction('UP')}
              aria-label="Up"
              className="calc-key flex items-center justify-center rounded-md bg-[#1f232c] hover:bg-[#2a303c] text-slate-200 active:scale-95 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <div />

            <button
              type="button"
              onClick={() => onAction('LEFT')}
              aria-label="Left"
              className="calc-key flex items-center justify-center rounded-md bg-[#1f232c] hover:bg-[#2a303c] text-slate-200 active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAction('OK')}
              className="calc-key flex items-center justify-center rounded-full bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-[9px] font-bold text-emerald-300 active:scale-95 cursor-pointer"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => onAction('RIGHT')}
              aria-label="Right"
              className="calc-key flex items-center justify-center rounded-md bg-[#1f232c] hover:bg-[#2a303c] text-slate-200 active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <div />
            <button
              type="button"
              onClick={() => onAction('DOWN')}
              aria-label="Down"
              className="calc-key flex items-center justify-center rounded-md bg-[#1f232c] hover:bg-[#2a303c] text-slate-200 active:scale-95 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <div />
          </div>
        </div>

        {/* 5th column: MENU(SETUP) + ∫(d/dx) */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => (shiftActive ? onAction('ANGLE_TOGGLE') : onAction('MENU'))}
            className={`${baseKeyClass} h-9 bg-[#1a1d24] hover:bg-[#232730] border-slate-700/80 text-slate-100`}
          >
            <span className="text-[7.5px] font-mono text-amber-400 leading-none mb-0.5">
              SETUP
            </span>
            <span className="text-[10px] font-bold leading-none">MENU</span>
          </button>
          {renderSciKey({
            main: '∫',
            shift: 'd/dx',
            onPress: () => onInsert('∫(x^2, 0, 1)'),
            onShift: () => onInsert('d/dx(x^2, 1)'),
          })}
        </div>

        {/* 6th column: ON + x */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onAction('AC')}
            className={`${baseKeyClass} h-9 bg-[#27171a] hover:bg-[#351f24] border-rose-900/60 text-rose-200 text-[10px] font-bold`}
          >
            ON
          </button>
          {renderSciKey({
            main: 'x',
            shift: 'Σ',
            onPress: () => onInsert('x'),
            onShift: () => onInsert('Σ(x, 1, 10)'),
          })}
        </div>
      </div>

      {/* Scientific Function Keys (6 columns x 3 rows) */}
      <div className="grid grid-cols-6 gap-1.5">{sciGridKeys.map(renderSciKey)}</div>

      {/* Crisp Number Pad (5 columns x 4 rows) matching 991EX photo */}
      <div className="grid grid-cols-5 gap-1.5 pt-0.5">
        {/* Row 1: 7(CONST) 8(CONV) 9(RESET) DEL AC */}
        <button
          type="button"
          onClick={() => (shiftActive ? onAction('CONST') : onInsert('7'))}
          className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">CONST</span>
          <span className="text-base font-semibold leading-none">7</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onAction('CONV') : onInsert('8'))}
          className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">CONV</span>
          <span className="text-base font-semibold leading-none">8</span>
        </button>
        <button
          type="button"
          onClick={() => onInsert('9')}
          className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">RESET</span>
          <span className="text-base font-semibold leading-none">9</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onAction('UNDO') : onAction('DEL'))}
          className={`${baseKeyClass} h-12 bg-[#1e2d4a] hover:bg-[#263a5f] border-sky-700/60 text-sky-100 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">UNDO</span>
          <span className="text-xs font-bold leading-none">DEL</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('AC')}
          className={`${baseKeyClass} h-12 bg-[#1e2d4a] hover:bg-[#263a5f] border-sky-700/60 text-sky-100 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">OFF</span>
          <span className="text-xs font-bold leading-none">AC</span>
        </button>

        {/* Row 2: 4 5 6 ×(nPr) ÷(nCr) */}
        {['4', '5', '6'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onInsert(n)}
            className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white text-base font-semibold shadow-sm`}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('nPr(') : onInsert('×'))}
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-emerald-300 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">nPr</span>
          <span className="text-lg font-medium leading-none">×</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('nCr(') : onInsert('÷'))}
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-emerald-300 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">nCr</span>
          <span className="text-lg font-medium leading-none">÷</span>
        </button>

        {/* Row 3: 1 2 3 +(Pol) −(Rec) */}
        {['1', '2', '3'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onInsert(n)}
            className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white text-base font-semibold shadow-sm`}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onInsert('+')}
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-emerald-300 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">Pol</span>
          <span className="text-lg font-medium leading-none">+</span>
        </button>
        <button
          type="button"
          onClick={() => onInsert('−')}
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-emerald-300 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">Rec</span>
          <span className="text-lg font-medium leading-none">−</span>
        </button>

        {/* Row 4: 0 . ×10ˣ(π/e) Ans(%) =(≈) */}
        <button
          type="button"
          onClick={() => onInsert('0')}
          className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white text-base font-semibold shadow-sm`}
        >
          0
        </button>
        <button
          type="button"
          onClick={() => onInsert('.')}
          className={`${baseKeyClass} h-12 bg-[#232732] hover:bg-[#2d3240] border-slate-700/80 text-white text-lg font-bold shadow-sm`}
        >
          .
        </button>
        <button
          type="button"
          onClick={() =>
            shiftActive ? onInsert('π') : alphaActive ? onInsert('e') : onInsert('×10^')
          }
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-slate-200 shadow-sm`}
        >
          <div className="w-full flex justify-between px-1.5 text-[8px] font-mono leading-none mb-0.5">
            <span className="text-amber-400">π</span>
            <span className="text-rose-400">e</span>
          </div>
          <span className="text-xs font-semibold leading-none">×10ˣ</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('/100') : onInsert('Ans'))}
          className={`${baseKeyClass} h-12 bg-[#1c2029] hover:bg-[#252a36] border-slate-700/80 text-sky-300 shadow-sm`}
        >
          <span className="text-[8px] font-mono text-amber-400 leading-none mb-0.5">%</span>
          <span className="text-xs font-bold leading-none">Ans</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('EVAL')}
          className={`${baseKeyClass} h-12 bg-emerald-600 hover:bg-emerald-500 border-emerald-400/60 text-white shadow-[0_2px_10px_rgba(16,185,129,0.25)]`}
        >
          <span className="text-[8px] font-mono text-amber-200 leading-none mb-0.5">≈</span>
          <span className="text-lg font-bold leading-none">=</span>
        </button>
      </div>
    </div>
  );
};
