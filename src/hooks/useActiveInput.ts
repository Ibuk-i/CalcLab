import { useCallback, useEffect, useRef } from 'react';

type TextInputEl = HTMLInputElement | HTMLTextAreaElement;

function isEditableTextInput(el: EventTarget | null): el is TextInputEl {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest('dialog')) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    return (
      (type === 'text' || type === 'search' || type === 'url' || type === 'tel') &&
      !el.readOnly &&
      !el.disabled
    );
  }
  return false;
}

function setNativeInputValue(el: TextInputEl, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function safeSetSelection(el: TextInputEl, start: number, end: number): void {
  try {
    el.setSelectionRange(start, end);
  } catch {
    // ignore for input types that don't support selectionRange
  }
}

export interface ActiveInputBridge {
  /** Returns true if an external input box currently receives keypad input. */
  hasActiveInput: () => boolean;
  /** Clears tracked input so keypad routes back to the main LCD expression. */
  clearActiveInput: () => void;
  /** Insert token into the active input; returns true if handled. */
  insertIntoActive: (token: string) => boolean;
  /** Delete char/selection before caret; returns true if handled. */
  backspaceActive: () => boolean;
  /** Clear active input text; returns true if handled. */
  clearActiveValue: () => boolean;
  /** Move caret left/right inside active input; returns true if handled. */
  moveActiveCursor: (delta: -1 | 1) => boolean;
  /** Undo last keypad edit on active input; returns true if handled. */
  undoActive: () => boolean;
  /** Dispatch Enter on active input; returns true if handled. */
  submitActive: () => boolean;
}

export function useActiveInput(): ActiveInputBridge {
  const activeElRef = useRef<TextInputEl | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const undoMapRef = useRef<WeakMap<TextInputEl, string[]>>(new WeakMap());

  useEffect(() => {
    const syncSelection = (el: TextInputEl) => {
      try {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? el.value.length;
        selectionRef.current = { start, end };
      } catch {
        selectionRef.current = { start: el.value.length, end: el.value.length };
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isEditableTextInput(e.target)) {
        const target = e.target;
        activeElRef.current = target;
        // Defer slightly so onFocus handlers (like e.target.select()) finish first
        queueMicrotask(() => {
          if (activeElRef.current === target) syncSelection(target);
        });
      }
    };

    const onSelectLike = (e: Event) => {
      if (isEditableTextInput(e.target) && e.target === activeElRef.current) {
        syncSelection(e.target);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keyup', onSelectLike);
    document.addEventListener('mouseup', onSelectLike);
    document.addEventListener('select', onSelectLike);
    document.addEventListener('input', onSelectLike);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keyup', onSelectLike);
      document.removeEventListener('mouseup', onSelectLike);
      document.removeEventListener('select', onSelectLike);
      document.removeEventListener('input', onSelectLike);
    };
  }, []);

  const getValidEl = useCallback((): TextInputEl | null => {
    const el = activeElRef.current;
    if (!el || !document.body.contains(el) || el.disabled || el.readOnly) {
      activeElRef.current = null;
      return null;
    }
    return el;
  }, []);

  const getRange = useCallback((el: TextInputEl): { start: number; end: number } => {
    if (document.activeElement === el) {
      try {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? el.value.length;
        return { start, end };
      } catch {
        // fall through
      }
    }
    const len = el.value.length;
    return {
      start: Math.min(selectionRef.current.start, len),
      end: Math.min(selectionRef.current.end, len),
    };
  }, []);

  const pushUndo = useCallback((el: TextInputEl, prevVal: string) => {
    const stack = undoMapRef.current.get(el) ?? [];
    stack.push(prevVal);
    if (stack.length > 25) stack.shift();
    undoMapRef.current.set(el, stack);
  }, []);

  const hasActiveInput = useCallback(() => getValidEl() !== null, [getValidEl]);

  const clearActiveInput = useCallback(() => {
    activeElRef.current = null;
  }, []);

  const insertIntoActive = useCallback(
    (token: string) => {
      const el = getValidEl();
      if (!el) return false;
      // Convert Unicode minus to ASCII '-' so numeric & Number() inputs work everywhere
      const normalizedToken = token.replace(/−/g, '-');
      const { start, end } = getRange(el);
      const prevVal = el.value;
      pushUndo(el, prevVal);
      const nextVal = prevVal.slice(0, start) + normalizedToken + prevVal.slice(end);
      const nextPos = start + normalizedToken.length;
      setNativeInputValue(el, nextVal);
      selectionRef.current = { start: nextPos, end: nextPos };
      if (document.activeElement === el) {
        safeSetSelection(el, nextPos, nextPos);
      }
      return true;
    },
    [getValidEl, getRange, pushUndo]
  );

  const backspaceActive = useCallback(() => {
    const el = getValidEl();
    if (!el) return false;
    const { start, end } = getRange(el);
    const prevVal = el.value;
    if (start === 0 && end === 0) return true;
    pushUndo(el, prevVal);
    let nextVal: string;
    let nextPos: number;
    if (end > start) {
      nextVal = prevVal.slice(0, start) + prevVal.slice(end);
      nextPos = start;
    } else {
      nextVal = prevVal.slice(0, start - 1) + prevVal.slice(start);
      nextPos = Math.max(0, start - 1);
    }
    setNativeInputValue(el, nextVal);
    selectionRef.current = { start: nextPos, end: nextPos };
    if (document.activeElement === el) {
      safeSetSelection(el, nextPos, nextPos);
    }
    return true;
  }, [getValidEl, getRange, pushUndo]);

  const clearActiveValue = useCallback(() => {
    const el = getValidEl();
    if (!el) return false;
    if (el.value !== '') {
      pushUndo(el, el.value);
      setNativeInputValue(el, '');
    }
    selectionRef.current = { start: 0, end: 0 };
    if (document.activeElement === el) {
      safeSetSelection(el, 0, 0);
    }
    return true;
  }, [getValidEl, pushUndo]);

  const moveActiveCursor = useCallback(
    (delta: -1 | 1) => {
      const el = getValidEl();
      if (!el) return false;
      const { start, end } = getRange(el);
      const base = delta < 0 ? Math.min(start, end) : Math.max(start, end);
      const nextPos = Math.max(0, Math.min(el.value.length, base + delta));
      selectionRef.current = { start: nextPos, end: nextPos };
      if (document.activeElement === el) {
        safeSetSelection(el, nextPos, nextPos);
      }
      return true;
    },
    [getValidEl, getRange]
  );

  const undoActive = useCallback(() => {
    const el = getValidEl();
    if (!el) return false;
    const stack = undoMapRef.current.get(el);
    if (!stack || stack.length === 0) return true;
    const prevVal = stack.pop()!;
    setNativeInputValue(el, prevVal);
    const nextPos = prevVal.length;
    selectionRef.current = { start: nextPos, end: nextPos };
    if (document.activeElement === el) {
      safeSetSelection(el, nextPos, nextPos);
    }
    return true;
  }, [getValidEl]);

  const submitActive = useCallback(() => {
    const el = getValidEl();
    if (!el) return false;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    return true;
  }, [getValidEl]);

  return {
    hasActiveInput,
    clearActiveInput,
    insertIntoActive,
    backspaceActive,
    clearActiveValue,
    moveActiveCursor,
    undoActive,
    submitActive,
  };
}
