import { useEffect, useState } from 'react';
import { Check, ClipboardCopy } from 'lucide-react';
import { snapToStandardValue, formatComponent } from '../lib/componentSnapper';
import { reportText } from '../lib/report';
import type { StepByStepResult } from '../lib/aiHelper';

const pill =
  'inline-flex items-center gap-1 rounded-full border border-lab-ink/35 bg-lab-action/60 hover:bg-lab-action-hover text-lab-ink text-[11px] font-semibold py-1 px-2 cursor-pointer';
export function ReportTools({
  expression,
  latex,
  steps,
  value,
}: {
  expression: string;
  latex: string;
  steps?: StepByStepResult | null;
  value?: number;
}) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState('Ω');
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (status !== 'Copied') return;
    const id = setTimeout(() => setStatus(''), 1800);
    return () => clearTimeout(id);
  }, [status]);
  const text = reportText(expression, latex, steps);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
    } catch {
      setStatus('Select and copy the report below.');
    }
  }
  return (
    <>
      {value !== undefined && value >= 1e-12 && value <= 1e9 && (
        <button
          type="button"
          className={pill}
          aria-expanded={open}
          title="Nearest standard component"
          onClick={() => setOpen(!open)}
        >
          E24
        </button>
      )}
      <button
        type="button"
        className={pill}
        onClick={copy}
        title="Copy for Report"
        aria-label="Copy for Report"
      >
        {status === 'Copied' ? (
          <>
            <Check size={12} />
            Copied
          </>
        ) : (
          <ClipboardCopy size={13} />
        )}
      </button>
      {status && status !== 'Copied' && (
        <label className="order-last w-full text-lab-soft">
          {status}
          <textarea className="w-full" readOnly value={text} onFocus={(e) => e.target.select()} />
        </label>
      )}
      {open && value !== undefined && (
        <section className="order-last w-full bg-lab-deep rounded-lg p-2 text-lab-ink space-y-1">
          <div className="flex gap-1 items-center">
            <strong className="mr-auto">Nearest standard</strong>
            {['Ω', 'F', 'H'].map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                className={pill + ' aria-pressed:border-lab-ink'}
                onClick={() => setUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
          {(['E12', 'E24'] as const).map((s) => {
            const { nearest, percentError } = snapToStandardValue(value, s);
            return (
              <div key={s} className="flex justify-between gap-1">
                <span>
                  {s} ({s === 'E12' ? '10' : '5'}%)
                </span>
                <strong>{formatComponent(nearest, unit)}</strong>
                <span title={percentError + '%'}>
                  {percentError > 0 ? '+' : ''}
                  {Number(percentError.toPrecision(7))}%
                </span>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
