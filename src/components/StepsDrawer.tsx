import { useState } from 'react';
import { Check, Copy, ListOrdered, LoaderCircle, Sparkles, WandSparkles, X } from 'lucide-react';
import { renderKatexHtml } from '../engine/latexConverter';
import { useAiRequest } from '../hooks/useAiRequest';
import { ReportTools } from './ReportTools';
import {
  convertToExactForm,
  getStepByStepSolution,
  suggestErrorFix,
  type StepByStepResult,
  type ExactFormSuggestion,
} from '../lib/aiHelper';

const pill =
  'inline-flex items-center justify-center gap-1 rounded-full border border-lab-ink/35 bg-lab-action/60 hover:bg-lab-action-hover text-lab-ink text-[11px] font-semibold py-1 px-2 cursor-pointer disabled:opacity-60';
function Equation({ latex }: { latex: string }) {
  const html = renderKatexHtml(latex, false, true);
  return html ? (
    <div className="overflow-x-auto py-1 text-sm text-lab-ink" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span>{latex}</span>
  );
}

interface StepsProps {
  expression: string;
  result: string;
  mode: string;
  angleUnit?: string;
  decimal?: string;
  resultLatex?: string;
  componentValue?: number;
}

export function StepsDrawer(props: StepsProps) {
  return <Drawer key={JSON.stringify(props)} {...props} />;
}

function Drawer({ expression, result, mode, angleUnit, decimal, resultLatex, componentValue }: StepsProps) {
  const { request, cancel, busy, error } = useAiRequest();
  const [view, setView] = useState<'steps' | 'exact' | null>(null);
  const [steps, setSteps] = useState<StepByStepResult | null>(null);
  const [exact, setExact] = useState<ExactFormSuggestion | null>(null);
  const [copied, setCopied] = useState<'yes' | 'manual' | null>(null);
  const close = () => {
    cancel();
    setView(null);
    setCopied(null);
  };
  function toggle(next: 'steps' | 'exact', retry = false) {
    if (next === view && !retry) {
      close();
      return;
    }
    close();
    if ((next === 'steps' && steps) || (next === 'exact' && exact)) {
      setView(next);
      return;
    }
    void request(
      async (signal) => {
        setView(next);
        if (next === 'steps') return getStepByStepSolution(expression, result, mode, angleUnit, signal);
        return convertToExactForm(expression, decimal!, angleUnit, signal);
      },
      (data) => {
        if (data && 'steps' in data) setSteps(data);
        else setExact(data);
      },
    );
  }
  const latex = steps ? [...steps.steps.map((s) => s.latex), steps.finalLatex].join('\n\n') : '';
  async function copy() {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied('yes');
    } catch {
      setCopied('manual');
    }
  }
  return (
    <div className="min-w-0 mt-1 text-xs font-mono">
      <div className="flex flex-wrap justify-end gap-1.5">
        <ReportTools
          expression={expression}
          latex={resultLatex || '\\text{' + result.replace(/[{}]/g, '') + '}'}
          value={componentValue}
          steps={view === 'steps' ? steps : null}
        />
        {decimal !== undefined && (
          <button
            type="button"
            className={pill}
            aria-expanded={view === 'exact'}
            onClick={() => toggle('exact')}
          >
            <Sparkles size={12} />
            Exact
          </button>
        )}
        <button
          type="button"
          className={pill}
          aria-expanded={view === 'steps'}
          onClick={() => toggle('steps')}
        >
          <ListOrdered size={13} />
          Steps
        </button>
      </div>
      {view && (
        <section
          aria-label={view === 'steps' ? 'Solution steps' : 'Exact form'}
          className="mt-1.5 rounded-lg border border-lab-border bg-lab-deep p-2.5 text-left text-lab-soft"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 break-words font-semibold text-lab-ink">
              {view === 'steps' ? steps?.title || 'Solution steps' : 'Exact form'}
            </h3>
            <button
              type="button"
              onClick={close}
              aria-label="Close explanation"
              className="cursor-pointer p-1"
            >
              <X size={14} />
            </button>
          </div>
          {busy ? (
            <div role="status" className="flex gap-2 items-center py-2">
              <LoaderCircle size={14} className="animate-spin" />
              Working…
            </div>
          ) : error ? (
            <div role="alert" className="flex items-center gap-2">
              <span className="flex-1">{error}</span>
              <button type="button" className={pill} onClick={() => toggle(view, true)}>
                Retry
              </button>
            </div>
          ) : view === 'steps' && steps ? (
            <>
              <ol className="divide-y divide-lab-border/70">
                {steps.steps.map((step, i) => (
                  <li key={i} className="flex gap-2 py-2">
                    <span className="shrink-0 flex items-center justify-center size-5 rounded-full bg-lab-action text-lab-ink">
                      {i + 1}
                    </span>
                    <div className="min-w-0 break-words">
                      <p>{step.explanation}</p>
                      <Equation latex={step.latex} />
                    </div>
                  </li>
                ))}
              </ol>
              <div className="bg-lab-bar rounded px-2 py-1">
                <Equation latex={steps.finalLatex} />
              </div>
              <div className="flex items-center justify-between gap-2 mt-2">
                <span className="text-[10px] text-lab-muted">AI-generated steps</span>
                <button type="button" className={pill} onClick={copy}>
                  {copied === 'yes' ? (
                    <>
                      <Check size={12} />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      Copy LaTeX
                    </>
                  )}
                </button>
              </div>
              {copied === 'manual' && (
                <textarea
                  aria-label="Select and copy LaTeX"
                  className="w-full mt-2 bg-lab-bar p-2"
                  readOnly
                  onFocus={(e) => e.target.select()}
                  value={latex}
                />
              )}
            </>
          ) : exact ? (
            <>
              <Equation latex={exact.exactLatex} />
              {exact.note && <p>{exact.note}</p>}
            </>
          ) : (
            <p>No matching exact form was verified.</p>
          )}
        </section>
      )}
    </div>
  );
}

interface FixProps {
  expression: string;
  error?: string | null;
  mode: string;
  onApply: (value: string) => void | string;
}

export function FixPill(props: FixProps) {
  const [notice, setNotice] = useState<{ value: string; reason: string } | null>(null);
  if (!props.error)
    return notice?.value === props.expression ? (
      <span role="status" className="text-[11px] text-lab-ink break-words">
        {notice.reason}
      </span>
    ) : null;
  if (!props.expression.trim()) return null;
  return (
    <FixAction
      key={JSON.stringify([props.expression, props.error, props.mode])}
      {...props}
      onApplied={(value, reason) => setNotice({ value, reason })}
    />
  );
}

function FixAction({
  expression,
  error,
  mode,
  onApply,
  onApplied,
}: FixProps & { onApplied: (value: string, reason: string) => void }) {
  const { request, busy, error: failure } = useAiRequest();
  return (
    <span className="inline-flex flex-wrap items-center gap-1 ml-1">
      <button
        type="button"
        className={pill}
        disabled={busy}
        onClick={() =>
          request(
            (signal) => suggestErrorFix(expression, error!, mode, signal),
            ({ fixedExpression, reason }) => {
              if (fixedExpression === expression) throw new Error(reason);
              const applied = onApply(fixedExpression);
              onApplied(applied ?? fixedExpression, reason);
            },
          )
        }
      >
        {busy ? <LoaderCircle className="animate-spin" size={12} /> : <WandSparkles size={12} />}Fix
      </button>
      {failure && (
        <span role="alert" className="text-lab-soft text-[11px]">
          {failure}
        </span>
      )}
    </span>
  );
}

// Coefficient editors have no single expression string. Keep their shape and
// require a complete, finite numeric replacement before touching any field.
export function CoefficientFix({
  values,
  mode,
  error,
  onChange,
}: {
  values: string[];
  mode: string;
  error?: string | null;
  onChange: (values: string[]) => void;
}) {
  return (
    <FixPill
      expression={JSON.stringify(values)}
      mode={mode}
      error={error}
      onApply={(text) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        if (
          !Array.isArray(parsed) ||
          parsed.length !== values.length ||
          !parsed.every(
            (item) =>
              (typeof item === 'number' || (typeof item === 'string' && item.trim() !== '')) &&
              Number.isFinite(Number(item)),
          )
        ) {
          throw new Error('No valid coefficient correction was found.');
        }
        const next = parsed.map(String);
        onChange(next);
        return JSON.stringify(next);
      }}
    />
  );
}
