import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, BookmarkPlus, Check, LoaderCircle, Sparkles, X } from 'lucide-react';
import {
  findSmartFormula,
  hasAiConfigured,
  type SmartFormulaResult,
  type FormulaVariable,
} from '../lib/aiHelper';
import { formulaName, historyChoices, prepareFormula, solveFormula } from '../engine/smartFormula';
import { renderKatexHtml } from '../engine/latexConverter';
import type { AngleUnit, CustomFormula, HistoryEntry, VariableScope } from '../engine/types';

interface FinderProps {
  formulasStored: boolean;
  history: HistoryEntry[];
  scope: VariableScope;
  formulas: CustomFormula[];
  angleUnit: AngleUnit;
  onSettings: () => void;
  onUseResult: (value: string) => void;
  onSaveFormula: (formula: CustomFormula) => void;
}

type Lookup = SmartFormulaResult & ReturnType<typeof prepareFormula>;
const button =
  'inline-flex items-center justify-center gap-1 rounded-md border border-lab-border px-2 py-1.5 text-lab-soft bg-lab-action hover:bg-lab-action-hover cursor-pointer disabled:opacity-50 disabled:cursor-default';
const field =
  'min-w-0 rounded-md border border-lab-border bg-lab-deep px-2 py-1.5 text-lab-light placeholder:text-lab-muted focus:border-lab-ink';

function VariableInput({
  variable,
  scope,
  history,
  value,
  change,
  invalid,
}: Pick<FinderProps, 'scope' | 'history'> & {
  variable: FormulaVariable;
  value: string;
  change: (text: string) => void;
  invalid: boolean;
}) {
  const choices = useMemo(() => historyChoices(variable, scope, history), [variable, scope, history]);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="break-words min-w-0 flex-1 text-lab-soft">{variable.label}</span>
        {variable.defaultUnit && (
          <span className="text-[10px] rounded bg-lab-action/60 px-1.5 text-lab-ink">
            {variable.defaultUnit}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 text-lab-ink">
          <span className="max-w-20 break-all">{variable.symbol} =</span>
          <input
            type="text"
            aria-label={variable.symbol + ' — ' + variable.label}
            className={field + ' flex-1 w-full'}
            placeholder="Value or expression"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid}
            value={value}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <select
          aria-label={'Paste from history for ' + variable.symbol}
          title="Paste from history"
          className="max-w-[40%] w-32 cursor-pointer rounded-full border border-lab-border bg-lab-bar px-1.5 py-1.5 text-[10px] text-lab-soft"
          value=""
          disabled={!choices.length}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => change(e.target.value)}
        >
          <option value="" disabled>
            Paste from history
          </option>
          {choices.map(({ label, value }, i) => (
            <option key={i} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {invalid && (
        <p className="text-lab-alpha text-[11px]">
          Enter a real number or expression{variable.defaultUnit ? ' in ' + variable.defaultUnit : ''}.
        </p>
      )}
    </div>
  );
}

function Solver({
  result,
  history,
  scope,
  angleUnit,
  formulas,
  formulasStored,
  onSaveFormula,
  onUseResult,
  onDismiss,
}: FinderProps & {
  result: Lookup;
  onDismiss: () => void;
}) {
  const [values, setValues] = useState(() => result.variables.map(() => ''));
  const [savedId, setSavedId] = useState('');
  const saved = formulas.find(
    (f) => f.id === savedId && f.body === result.body && f.params.join() === result.params.join(),
  );
  const equation = useMemo(() => renderKatexHtml(result.latex, true, true), [result.latex]);
  const answer = useMemo(
    () => solveFormula(result, values, angleUnit, scope, formulas),
    [result, values, angleUnit, scope, formulas],
  );
  function save() {
    const id = 'smart-formula-' + Date.now();
    onSaveFormula({
      id,
      name: formulaName(result.name, formulas),
      params: result.params,
      body: result.body,
      description: [
        result.name,
        result.variables
          .map((v, i) => (v.defaultUnit ? result.params[i] + ' in ' + v.defaultUnit : ''))
          .filter(Boolean)
          .join(', '),
        result.note,
      ]
        .filter(Boolean)
        .join(' · '),
    });
    setSavedId(id);
  }
  return (
    <div className="space-y-2 pt-2 border-t border-lab-border">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-lab-light break-words min-w-0">{result.name}</h3>
        <button
          type="button"
          aria-label="Close formula"
          className="cursor-pointer p-1 text-lab-muted hover:text-lab-light"
          onClick={onDismiss}
        >
          <X size={14} />
        </button>
      </div>
      {result.note && <p className="text-[11px] text-lab-muted break-words">{result.note}</p>}
      {equation ? (
        <div
          className="katex-lcd overflow-x-auto rounded-md bg-lab-deep px-2 text-sm text-lab-ink"
          dangerouslySetInnerHTML={{ __html: equation }}
        />
      ) : (
        <p className="break-all">{result.latex}</p>
      )}
      {result.variables.map((variable, index) => (
        <VariableInput
          key={variable.symbol}
          variable={variable}
          history={history}
          scope={scope}
          value={values[index]}
          invalid={answer.invalidIndex === index}
          change={(value) => setValues((old) => old.map((item, i) => (i === index ? value : item)))}
        />
      ))}
      <div className="rounded-md bg-lab-deep p-2 flex items-center justify-between gap-2">
        <span className="text-[10px] text-lab-muted uppercase">Result</span>
        <output
          aria-live="polite"
          className={
            answer.text
              ? 'text-base font-semibold text-lab-ink break-all'
              : 'text-[11px] text-lab-soft text-right'
          }
        >
          {answer.text ?? answer.error ?? 'Enter all values'}
        </output>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={answer.value === undefined}
          className={button + ' flex-1'}
          onClick={() => {
            if (answer.value !== undefined) onUseResult(answer.value);
          }}
        >
          <ArrowUpRight size={14} />
          Use Result
        </button>
        <button type="button" className={button + ' flex-1'} disabled={!!saved} onClick={save}>
          {saved ? (
            <>
              <Check size={14} />
              {formulasStored ? 'Saved' : 'Session only'}
            </>
          ) : (
            <>
              <BookmarkPlus size={14} />
              Save Formula
            </>
          )}
        </button>
      </div>
      {saved && (
        <p role="status" className="text-lab-ink text-[11px] break-all">
          {formulasStored ? 'Saved as' : 'Available this session as'} {saved.name}({saved.params.join(', ')})
        </p>
      )}
    </div>
  );
}

export function SmartFormulaFinder(props: FinderProps) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Lookup | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const configured = hasAiConfigured();
  useEffect(() => () => request.current?.abort(), []);
  async function find() {
    if (!query.trim() || !hasAiConfigured() || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const found = await findSmartFormula(query, controller.signal);
      if (!controller.signal.aborted) setResult({ ...found, ...prepareFormula(found) });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Unable to find a formula.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section
      aria-label="Smart Formula Finder"
      className="rounded-lg border border-lab-border bg-lab-bar p-2.5 space-y-2"
    >
      <div className="flex items-center gap-1.5 text-lab-ink font-semibold">
        <Sparkles size={14} />
        Smart Formula Finder
      </div>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <input
          type="text"
          className={field + ' flex-1'}
          aria-label="Formula name or concept"
          placeholder="e.g. resonant frequency"
          value={query}
          autoComplete="off"
          onChange={(e) => {
            request.current?.abort();
            setBusy(false);
            setQuery(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void find();
            }
          }}
        />
        <button
          type="submit"
          disabled={busy || !configured || !query.trim()}
          className={button + ' min-w-14'}
        >
          {busy ? <LoaderCircle aria-label="Searching" className="animate-spin" size={14} /> : 'Find'}
        </button>
      </form>
      {!configured && (
        <div className="flex items-center gap-2 text-[11px] text-lab-soft">
          <span className="flex-1">Add a Gemini key to look up formulas.</span>
          <button type="button" className={button} onClick={props.onSettings}>
            AI settings
          </button>
        </div>
      )}
      {configured && error && (
        <div role="alert" className="flex items-center gap-2 text-[11px] text-lab-soft">
          <span className="flex-1">{error}</span>
          <button className={button} type="button" onClick={find}>
            Retry
          </button>
        </div>
      )}
      {result && <Solver {...props} result={result} onDismiss={() => setResult(null)} />}
    </section>
  );
}
