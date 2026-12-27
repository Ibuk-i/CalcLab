import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  GEMINI_MODELS,
  clearGeminiApiKey,
  getGeminiApiKey,
  getGeminiModel,
  hasAiConfigured,
  setGeminiApiKey,
  setGeminiModel,
  testGeminiApiKey,
} from '../lib/aiHelper';

export function AiSettingsButton({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const [saved, setSaved] = useState(hasAiConfigured);
  useEffect(() => {
    const refresh = () => setSaved(hasAiConfigured());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  return (
    <>
      <button
        type="button"
        className="cl-theme-toggle relative"
        title="AI settings"
        aria-label={saved ? 'AI settings, key saved' : 'AI settings'}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Sparkles size={14} />
        {saved && (
          <span className="absolute -top-1 -right-1 size-2 rounded-full bg-lab-success ring-2 ring-[var(--cl-panel-bg)]" />
        )}
      </button>
      {open && <AiSettingsModal onClose={() => setOpen(false)} onSaved={setSaved} />}
    </>
  );
}

const secondary =
  'rounded-lg border border-lab-border px-3 py-2 text-lab-soft hover:bg-lab-action disabled:opacity-50 cursor-pointer';
const field =
  'w-full min-w-0 rounded-lg border border-lab-border bg-lab-deep p-2.5 text-lab-ink outline-lab-ink';

export function AiSettingsModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (saved: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [key, setKey] = useState(getGeminiApiKey);
  const [model, setModel] = useState(getGeminiModel);
  const [custom, setCustom] = useState(() => !GEMINI_MODELS.some((id) => id === model));
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => {
      pending.current?.abort();
      node.close();
    };
  }, []);

  function resetStatus() {
    pending.current?.abort();
    setBusy(false);
    setMessage('');
    setConnected(false);
  }

  async function paste() {
    resetStatus();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const text = await navigator.clipboard.readText();
      if (controller.signal.aborted) return;
      if (!text.trim()) throw new Error();
      setKey(text.trim());
      setVisible(false);
    } catch {
      if (controller.signal.aborted) return;
      input.current?.focus();
      setMessage('Paste directly into the key box using Ctrl+V, ⌘V, or a long press.');
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    resetStatus();
    if (!key.trim()) return setMessage('Paste your Gemini key first.');
    if (!model.trim() || model.includes('/')) return setMessage('Enter a model ID without a URL or path.');
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setVisible(false);
    try {
      const ok = await testGeminiApiKey(key, model, controller.signal);
      if (controller.signal.aborted) return;
      if (!ok) throw new Error('Gemini sent an unexpected reply. Try testing again.');
      setGeminiModel(model);
      setGeminiApiKey(key);
      onSaved(true);
      setConnected(true);
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(error instanceof Error ? error.message : 'Could not test this key.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function clear() {
    resetStatus();
    try {
      clearGeminiApiKey();
      setKey('');
      setVisible(false);
      onSaved(false);
      setMessage('Key cleared from this device.');
    } catch {
      setMessage('Could not clear the saved key. Check your site storage settings.');
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="ai-title"
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto max-h-[90dvh] w-[min(26rem,92vw)] overflow-y-auto rounded-2xl border border-lab-border bg-lab-screen p-5 text-sm text-lab-soft shadow-2xl backdrop:bg-lab-deep/70"
    >
      <div className="flex items-center justify-between">
        <h2 id="ai-title" className="flex items-center gap-2 text-base font-semibold text-lab-ink">
          <Sparkles size={17} /> AI settings
        </h2>
        <button
          type="button"
          aria-label="Close AI settings"
          className="cursor-pointer rounded-lg p-2 hover:bg-lab-action"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <p className="mt-2 leading-relaxed">
        To unlock smart features (step-by-step solve, formula finder, auto-fix), paste your free Google Gemini
        key below. It stays only on your device.
      </p>
      <form onSubmit={save} autoComplete="off" className="mt-4">
        <label htmlFor="gemini-key" className="font-medium text-lab-ink">
          Google Gemini key
        </label>
        <div className="mt-1.5 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              ref={input}
              id="gemini-key"
              type={visible ? 'text' : 'password'}
              placeholder="Paste your key"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={field + ' pr-16 font-mono'}
              value={key}
              disabled={busy}
              onChange={(event) => {
                resetStatus();
                setKey(event.target.value);
              }}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 cursor-pointer px-3 text-xs font-semibold text-lab-ink"
              onClick={() => setVisible(!visible)}
            >
              {visible ? 'Hide' : 'Show'}
            </button>
          </div>
          <button type="button" className={secondary} disabled={busy} onClick={paste}>
            Paste
          </button>
        </div>
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block py-1 font-semibold text-lab-ink hover:underline"
        >
          Get a free API key →
        </a>
        <details className="mt-1 rounded-lg bg-lab-bar p-3">
          <summary className="cursor-pointer font-medium">Need help? 3-step guide</summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Click the link above and sign in with your Google account.</li>
            <li>
              Click <strong>Create API key</strong>, then copy the generated key.
            </li>
            <li>
              Paste it into the box above and tap <strong>Save &amp; Test</strong>.
            </li>
          </ol>
        </details>
        <label className="mt-4 block text-xs text-lab-muted">
          Gemini model
          <select
            className={field + ' mt-1 text-sm'}
            disabled={busy}
            value={custom ? 'custom' : model}
            onChange={(event) => {
              resetStatus();
              const value = event.target.value;
              setCustom(value === 'custom');
              setModel(value === 'custom' ? '' : value);
            }}
          >
            {GEMINI_MODELS.map((id, i) => (
              <option key={id} value={id}>
                {id}
                {i === 0 ? ' (default)' : ''}
              </option>
            ))}
            <option value="custom">Custom model…</option>
          </select>
        </label>
        {custom && (
          <input
            aria-label="Custom model ID"
            placeholder="Model ID"
            className={field + ' mt-2'}
            value={model}
            disabled={busy}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(event) => {
              resetStatus();
              setModel(event.target.value);
            }}
          />
        )}
        <p className="mt-3 text-xs leading-relaxed text-lab-muted">
          Your key is stored in this browser and sent to Google when you test it or use a smart feature.
        </p>
        <div role="status" aria-live="polite">
          {connected && (
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-lab-success/15 px-2.5 py-1 text-xs font-bold text-lab-success">
              <Check size={14} /> Connected
            </span>
          )}
          {message && <p className="mt-3 text-lab-soft">{message}</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 cursor-pointer rounded-lg bg-lab-ink py-2.5 font-semibold text-lab-deep disabled:opacity-60"
          >
            {busy ? 'Testing…' : 'Save & Test'}
          </button>
          <button type="button" className={secondary} onClick={clear}>
            Clear
          </button>
        </div>
      </form>
      <p className="mt-4 text-center text-xs text-lab-muted">
        100% optional — CalcLab works offline without it.
      </p>
    </dialog>
  );
}
