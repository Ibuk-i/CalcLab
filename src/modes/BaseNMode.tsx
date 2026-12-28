import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { FixPill } from '../components/StepsDrawer';
import {
  evaluateBaseNExpression,
  formatBaseNCompact,
  formatBaseNGrouped,
  type BaseNOptnAction,
} from '../engine/baseNEngine';
import type { ModeBridgeHandlers } from '../engine/matrixVectorEngine';
import type { BaseType } from '../engine/types';

interface BaseNPanelProps {
  scan?: { base: BaseType; expression: string };
  bridgeRef?: React.MutableRefObject<ModeBridgeHandlers>;
  onOpenOptn?: () => void;
}

const BASES: { id: BaseType; label: string; keyHint: string }[] = [
  { id: 'DEC', label: 'DEC', keyHint: 'x²' },
  { id: 'HEX', label: 'HEX', keyHint: 'xⁿ' },
  { id: 'BIN', label: 'BIN', keyHint: 'log' },
  { id: 'OCT', label: 'OCT', keyHint: 'ln' },
];

const HEX_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

const LOGIC_QUICK = [
  { label: 'and', token: ' and ' },
  { label: 'or', token: ' or ' },
  { label: 'xor', token: ' xor ' },
  { label: 'xnor', token: ' xnor ' },
  { label: 'Not(', token: 'Not(' },
  { label: 'Neg(', token: 'Neg(' },
] as const;

const PREFIX_QUICK = [
  { label: 'd', token: 'd', title: 'Decimal prefix' },
  { label: 'h', token: 'h', title: 'Hexadecimal prefix' },
  { label: 'b', token: 'b', title: 'Binary prefix' },
  { label: 'o', token: 'o', title: 'Octal prefix' },
] as const;

export const BaseNPanel: React.FC<BaseNPanelProps> = ({ bridgeRef, onOpenOptn, scan }) => {
  const [activeBase, setActiveBase] = useState<BaseType>(scan?.base ?? 'DEC');
  const [expr, setExpr] = useState<string>(scan?.expression ?? '');
  const [result, setResult] = useState<number | null>(null);
  const [lastExprLabel, setLastExprLabel] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const evaluate = useCallback(
    (overrideExpr?: string, overrideBase?: BaseType) => {
      const targetExpr = (overrideExpr ?? expr).trim();
      const targetBase = overrideBase ?? activeBase;
      if (!targetExpr) {
        setResult(null);
        setLastExprLabel('');
        setError(null);
        setJustEvaluated(false);
        return;
      }
      try {
        const val = evaluateBaseNExpression(targetExpr, targetBase);
        setResult(val);
        setLastExprLabel(targetExpr);
        setError(null);
        setJustEvaluated(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Syntax ERROR');
        setJustEvaluated(false);
      }
    },
    [expr, activeBase]
  );

  // Instant conversion key behavior matching fx-991EX (pp. 23–24):
  // Pressing DEC/HEX/BIN/OCT converts the currently displayed result immediately!
  const switchBase = useCallback(
    (nextBase: BaseType) => {
      if (nextBase === activeBase) return;
      setError(null);
      if (result !== null && justEvaluated) {
        // Keep the numeric result and display it in the new base
        const compact = formatBaseNCompact(result, nextBase);
        setActiveBase(nextBase);
        setLastExprLabel(compact);
      } else {
        // If mid-expression, switch base for subsequent literals (or evaluate first if pure number)
        setActiveBase(nextBase);
      }
      setTimeout(() => inputRef.current?.focus(), 0);
    },
    [activeBase, result, justEvaluated]
  );

  const insertToken = useCallback(
    (token: string) => {
      setError(null);
      const input = inputRef.current;
      const isBinaryOp = /^\s*([+−\-×*÷/]|and|or|xor|xnor)\b/i.test(token);

      setExpr((prev) => {
        // Continue calculation from previous result when pressing a binary operator
        if (justEvaluated && result !== null && isBinaryOp) {
          const carry = formatBaseNCompact(result, activeBase);
          const next = `${carry}${token}`;
          setJustEvaluated(false);
          setTimeout(() => {
            inputRef.current?.focus();
            inputRef.current?.setSelectionRange(next.length, next.length);
          }, 0);
          return next;
        }
        setJustEvaluated(false);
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
          inputRef.current?.focus();
          inputRef.current?.setSelectionRange(next.length, next.length);
        }, 0);
        return next;
      });
    },
    [activeBase, justEvaluated, result]
  );

  // Register OPTN + fx-991EX Base-N keypad shortcuts (x²=DEC, xⁿ=HEX, log=BIN, ln=OCT, A–F)
  useEffect(() => {
    if (!bridgeRef) return;
    const handleOptn = (action: BaseNOptnAction) => {
      if (action.type === 'INSERT') insertToken(action.token);
    };

    bridgeRef.current = {
      baseNOptn: handleOptn,
      ac: () => {
        if (expr) {
          setExpr('');
          setError(null);
          setJustEvaluated(false);
          setTimeout(() => inputRef.current?.focus(), 0);
          return true;
        }
        setResult(null);
        setLastExprLabel('');
        setError(null);
        setJustEvaluated(false);
        return true;
      },
      eval: () => {
        evaluate();
        return true;
      },
      insert: (token: string) => {
        // Instant conversion keys (manual p. 23–24 blue legends on keypad)
        if (token === '²') {
          switchBase('DEC');
          return true;
        }
        if (token === '^(') {
          switchBase('HEX');
          return true;
        }
        if (token === 'log(') {
          switchBase('BIN');
          return true;
        }
        if (token === 'ln(') {
          switchBase('OCT');
          return true;
        }
        // Hex A–F direct key mappings when not using ALPHA (manual p. 23)
        if (token === '°') {
          insertToken('B');
          return true;
        }
        if (token === '⁻¹') {
          insertToken('C');
          return true;
        }
        if (token === 'sin(') {
          insertToken('D');
          return true;
        }
        if (token === 'cos(') {
          insertToken('E');
          return true;
        }
        if (token === 'tan(') {
          insertToken('F');
          return true;
        }
        // If input is focused, let activeInput handle standard characters
        if (document.activeElement === inputRef.current) {
          return false;
        }
        insertToken(token);
        return true;
      },
    };

    return () => {
      if (bridgeRef.current) {
        delete bridgeRef.current.baseNOptn;
        delete bridgeRef.current.ac;
        delete bridgeRef.current.eval;
        delete bridgeRef.current.insert;
      }
    };
  }, [bridgeRef, expr, evaluate, switchBase, insertToken]);

  const activeHexPrefix = activeBase === 'HEX' || /\bh[0-9A-Fa-f]*$/.test(expr);
  const displayValue = result === null ? null : result;

  return (
    <div className="space-y-2 text-xs font-mono">
      {/* Top Bar: Active Base Conversion Keys + OPTN */}
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-lab-deep/50">
        <div className="flex items-center gap-1 flex-wrap">
          {BASES.map((b) => {
            const active = activeBase === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => switchBase(b.id)}
                title={`Switch / convert to ${b.label} (${b.keyHint})`}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer border transition-colors ${
                  active
                    ? 'bg-lab-base/25 text-lab-light border-lab-base/70'
                    : 'bg-lab-deep/60 text-lab-ink border-lab-deep/50 hover:text-lab-soft'
                }`}
              >
                {b.label}
                <span className="ml-1 text-[8px] opacity-65 font-normal">{b.keyHint}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onOpenOptn?.()}
          className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-lab-deep/70 text-lab-soft border border-lab-border/50 hover:bg-lab-bar/60 cursor-pointer shrink-0"
        >
          OPTN
        </button>
      </div>

      {/* Expression Input Row */}
      <div className="bg-lab-deep p-2 rounded-lg border border-lab-border/60 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="text-lab-base font-bold">[{activeBase}]</span>
          <span className="text-lab-muted">32-bit Signed · Two&apos;s Complement</span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              setError(null);
              setJustEvaluated(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === '=') {
                e.preventDefault();
                evaluate();
              }
            }}
            placeholder="e.g. d10 + h10 + b10 + o10, Not(1010)"
            className="flex-1 min-w-0 px-2 py-1.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-xs outline-none placeholder:text-lab-muted focus:border-lab-ink"
          />
          {expr && (
            <button
              type="button"
              onClick={() => {
                setExpr('');
                setError(null);
                setJustEvaluated(false);
                inputRef.current?.focus();
              }}
              title="Clear expression"
              className="p-1.5 rounded bg-lab-deep/70 hover:bg-lab-deep/60 text-lab-alpha border border-lab-deep/60 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => evaluate()}
            title="Evaluate (=)"
            className="px-2.5 py-1.5 rounded bg-lab-action/80 hover:bg-lab-action-hover text-lab-light font-bold text-xs cursor-pointer flex items-center gap-1 shrink-0"
          >
            <Play className="w-3 h-3" /> =
          </button>
        </div>

        {/* Active Base Result Display */}
        <FixPill expression={expr} mode={'BASE_N '+activeBase} error={error} onApply={fixed=>{
          evaluateBaseNExpression(fixed,activeBase);
          setExpr(fixed); setError(null); setResult(null); setLastExprLabel(''); setJustEvaluated(false);
        }}/>
        {error ? (
          <div className="text-lab-alpha text-[10.5px] font-semibold pt-0.5">{error}</div>
        ) : (
          <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-lab-deep/40">
            <span className="text-[9.5px] text-lab-muted truncate">
              {lastExprLabel ? `${lastExprLabel} =` : 'Result'}
            </span>
            <span
              className={`font-bold text-lab-light text-right break-all ${
                activeBase === 'BIN' ? 'text-[10px] tracking-tight' : 'text-sm'
              }`}
            >
              {displayValue === null ? '—' : formatBaseNGrouped(displayValue, activeBase)}
            </span>
          </div>
        )}
      </div>

      {/* A–F Hex Input Keys */}
      <div className="grid grid-cols-6 gap-1">
        {HEX_KEYS.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => insertToken(hex)}
            title={`Hex digit ${hex}`}
            className={`py-1 rounded text-[10.5px] font-bold border cursor-pointer active:scale-95 transition-colors ${
              activeHexPrefix
                ? 'bg-lab-bar/40 hover:bg-lab-frame/55 text-lab-light border-lab-border/55'
                : 'bg-lab-bar hover:bg-lab-bar/40 text-lab-ink border-lab-deep/60'
            }`}
          >
            {hex}
          </button>
        ))}
      </div>

      {/* Quick Base Prefix & Bitwise Logic Strip (also in OPTN) */}
      <div className="flex flex-wrap items-center gap-1">
        {PREFIX_QUICK.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => insertToken(p.token)}
            title={p.title}
            className="px-2 py-0.5 rounded bg-lab-deep/35 hover:bg-lab-bar/45 text-lab-soft border border-lab-border/50 text-[10px] font-bold cursor-pointer"
          >
            {p.label}
          </button>
        ))}
        <span className="text-lab-muted text-[10px] px-0.5">|</span>
        {LOGIC_QUICK.map((op) => (
          <button
            key={op.label}
            type="button"
            onClick={() => insertToken(op.token)}
            className="px-1.5 py-0.5 rounded bg-lab-bar/40 hover:bg-lab-frame/55 text-lab-soft border border-lab-border/45 text-[10px] cursor-pointer"
          >
            {op.label}
          </button>
        ))}
      </div>

      {/* Live 4-Base Conversion Readout */}
      <div className="space-y-1 pt-1 border-t border-lab-deep/40">
        {BASES.map((b) => {
          const active = activeBase === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => switchBase(b.id)}
              className={`w-full px-2 py-1 rounded border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                active
                  ? 'bg-lab-deep/55 border-lab-base/50'
                  : 'bg-lab-deep border-lab-deep/50 hover:border-lab-border/60'
              }`}
            >
              <span
                className={`text-[10px] font-bold w-8 shrink-0 ${
                  active ? 'text-lab-soft' : 'text-lab-ink'
                }`}
              >
                {b.label}
              </span>
              <span
                className={`truncate text-right ${
                  b.id === 'BIN' ? 'text-[9.5px] tracking-tight' : 'text-[10.5px]'
                } ${active ? 'text-lab-light font-bold' : 'text-lab-soft'}`}
              >
                {displayValue === null ? '—' : formatBaseNGrouped(displayValue, b.id)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
