import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { OpenAiSettings } from '../lib/aiSettingsContext';
import { hasAiConfigured } from '../lib/aiHelper';

// A different calculation or a closed panel invalidates the previous response.
export function useAiRequest() {
  const settings = useContext(OpenAiSettings);
  const controller = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useLayoutEffect(() => () => controller.current?.abort(), []);
  function cancel() {
    controller.current?.abort();
    setBusy(false);
    setError('');
  }
  async function request<T>(task: (signal: AbortSignal) => Promise<T>, apply: (value: T) => void) {
    if (!hasAiConfigured()) {
      settings();
      return;
    }
    cancel();
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    try {
      const data = await task(current.signal);
      if (!current.signal.aborted) apply(data);
    } catch (e) {
      if (!current.signal.aborted)
        setError(e instanceof Error ? e.message : 'Could not complete this request.');
    } finally {
      if (!current.signal.aborted) setBusy(false);
    }
  }
  return { request, cancel, busy, error };
}
