import React, { useRef } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface KeypadProps {
  shiftActive: boolean;
  alphaActive: boolean;
  onToggleShift: () => void;
  onToggleAlpha: () => void;
  onInsert: (token: string) => void;
  onAction: (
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
  ) => void;
}

interface SciKeyDef {
  main: string;
  shift?: string;
  alpha?: string;
  alphaColor?: 'red' | 'blue' | 'purple' | 'memory';
  onPress: () => void;
  onShift?: () => void;
  onAlpha?: () => void;
  accent?: 'normal' | 'utility';
}

const alphaLabelClass = (c?: SciKeyDef['alphaColor']) => {
  if (c === 'blue') return 'cl-alpha-label--blue';
  if (c === 'purple') return 'cl-alpha-label--purple';
  if (c === 'memory') return 'cl-alpha-label--memory';
  return 'cl-alpha-label';
};

export const Keypad: React.FC<KeypadProps> = ({
  shiftActive,
  alphaActive,
  onToggleShift,
  onToggleAlpha,
  onInsert,
  onAction,
}) => {
  const pressedRef = useRef<HTMLButtonElement | null>(null);
  const clearPressed = () => {
    pressedRef.current?.classList.remove('is-pressed');
    pressedRef.current = null;
  };
  const setPressed = (target: EventTarget | null) => {
    const key = target instanceof Element ? target.closest('button.calc-key') : null;
    if (pressedRef.current && pressedRef.current !== key) {
      pressedRef.current.classList.remove('is-pressed');
    }
    if (key instanceof HTMLButtonElement) {
      key.classList.add('is-pressed');
      pressedRef.current = key;
    } else {
      pressedRef.current = null;
    }
  };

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
      onPress: () => onAction('DMS'),
      onShift: () => onAction('FACT'),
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
      alphaColor: 'memory',
      onPress: () => onAction('M_PLUS'),
      onShift: () => onAction('M_MINUS'),
      onAlpha: () => onInsert('M'),
    },
  ];

  const renderSciKey = (k: SciKeyDef) => (
    <button
      key={k.main}
      type="button"
      onClick={() => triggerKey(k)}
      className={`calc-key calc-key--function cl-fn-key ${
        k.accent === 'utility' ? 'cl-fn-key--utility' : ''
      }`}
    >
      <div className="cl-key-secondaries">
        <span className="cl-shift-label truncate">{k.shift ?? ''}</span>
        <span className={`${alphaLabelClass(k.alphaColor)} truncate`}>{k.alpha ?? ''}</span>
      </div>
      <span className="cl-fn-key__main">{k.main}</span>
    </button>
  );

  return (
    <div
      className={`flex flex-col gap-2 select-none ${
        shiftActive ? 'cl-keypad--shift' : alphaActive ? 'cl-keypad--alpha' : ''
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => setPressed(e.target)}
      onPointerUp={clearPressed}
      onPointerCancel={clearPressed}
      onPointerLeave={clearPressed}
    >
      {/* Top Control Section: SHIFT, ALPHA | D-PAD | MENU/SETUP, ON/AC */}
      <div className="grid grid-cols-6 items-start gap-1.5">
        {/* Left column: SHIFT + OPTN */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onToggleShift}
            aria-pressed={shiftActive}
            className={`calc-key calc-key--function cl-toggle-key ${
              shiftActive ? 'cl-toggle-key--shift-on' : 'cl-toggle-key--shift'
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
            aria-pressed={alphaActive}
            className={`calc-key calc-key--function cl-toggle-key ${
              alphaActive ? 'cl-toggle-key--alpha-on' : 'cl-toggle-key--alpha'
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
          <div className="cl-dpad-well">
            <div />
            <button
              type="button"
              onClick={() => onAction('UP')}
              aria-label="Up"
              className="calc-key calc-key--function cl-dpad-key"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <div />

            <button
              type="button"
              onClick={() => onAction('LEFT')}
              aria-label="Left"
              className="calc-key calc-key--function cl-dpad-key"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAction('OK')}
              className="calc-key calc-key--function cl-dpad-ok"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => onAction('RIGHT')}
              aria-label="Right"
              className="calc-key calc-key--function cl-dpad-key"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <div />
            <button
              type="button"
              onClick={() => onAction('DOWN')}
              aria-label="Down"
              className="calc-key calc-key--function cl-dpad-key"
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
            className="calc-key calc-key--function cl-toggle-key"
          >
            <span className="cl-toggle-key__sup">SETUP</span>
            <span className="cl-toggle-key__main">MENU</span>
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
            className="calc-key calc-key--function calc-key--ac cl-toggle-key"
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
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">CONST</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--digit">7</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onAction('CONV') : onInsert('8'))}
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">CONV</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--digit">8</span>
        </button>
        <button
          type="button"
          onClick={() => shiftActive ? onAction('RESET') : onInsert('9')}
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">RESET</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--digit">9</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onAction('UNDO') : onAction('DEL'))}
          className="calc-key calc-key--function calc-key--del cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">UNDO</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--small">DEL</span>
        </button>
        <button
          type="button"
          onClick={() => onAction(shiftActive ? 'OFF' : 'AC')}
          className="calc-key calc-key--function calc-key--ac cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">OFF</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--small">AC</span>
        </button>

        {/* Row 2: 4 5 6 ×(nPr) ÷(nCr) */}
        {['4', '5', '6'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onInsert(n)}
            className="calc-key calc-key--number cl-num-key"
          >
            <span className={`cl-num-key__main cl-num-key__main--digit`}>{n}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('nPr(') : onInsert('×'))}
          className="calc-key calc-key--function cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">nPr</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--operator">×</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('nCr(') : onInsert('÷'))}
          className="calc-key calc-key--function cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">nCr</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--operator">÷</span>
        </button>

        {/* Row 3: 1 2 3 +(Pol) −(Rec) */}
        {['1', '2', '3'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onInsert(n)}
            className="calc-key calc-key--number cl-num-key"
          >
            <span className="cl-num-key__main cl-num-key__main--digit">{n}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onInsert(shiftActive ? 'Pol(' : '+')}
          className="calc-key calc-key--function cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">Pol</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--operator">+</span>
        </button>
        <button
          type="button"
          onClick={() => onInsert(shiftActive ? 'Rec(' : '−')}
          className="calc-key calc-key--function cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">Rec</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--operator">−</span>
        </button>

        {/* Row 4: 0 . ×10ˣ(π/e) Ans(%) =(≈) */}
        <button
          type="button"
          onClick={() => onInsert('0')}
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__main cl-num-key__main--digit">0</span>
        </button>
        <button
          type="button"
          onClick={() => onInsert('.')}
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__main cl-num-key__main--dot">.</span>
        </button>
        <button
          type="button"
          onClick={() =>
            shiftActive ? onInsert('π') : alphaActive ? onInsert('e') : onInsert('×10^')
          }
          className="calc-key calc-key--number cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">π</span>
            <span className="cl-alpha-label">e</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--small">×10ˣ</span>
        </button>
        <button
          type="button"
          onClick={() => (shiftActive ? onInsert('/100') : onInsert('Ans'))}
          className="calc-key calc-key--function cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">%</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--small cl-num-key__main--ans">
            Ans
          </span>
        </button>
        <button
          type="button"
          onClick={() => onAction('EVAL')}
          className="calc-key calc-key--equals cl-num-key"
        >
          <span className="cl-num-key__secondary">
            <span className="cl-shift-label">≈</span>
          </span>
          <span className="cl-num-key__main cl-num-key__main--equals">=</span>
        </button>
      </div>
    </div>
  );
};
