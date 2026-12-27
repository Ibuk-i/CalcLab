import React, { useState } from 'react';
import { Pencil, Play, Plus, Trash2, ArrowUpRight, Check, X } from 'lucide-react';
import { evaluateExpression, math, normalizeOperators } from '../engine/mathEngine';
import type { AngleUnit, CustomFormula, HistoryEntry, VariableScope } from '../engine/types';
import { SmartFormulaFinder } from '../components/SmartFormulaFinder';
import { FixPill } from '../components/StepsDrawer';
import { safeScalarExpression } from '../lib/calculationHints';

interface FormulasPanelProps {
  formulasStored: boolean;
  scope: VariableScope;
  history: HistoryEntry[];
  onSettings: () => void;
  onUseResult: (value: string) => void;
  formulas: CustomFormula[];
  angleUnit: AngleUnit;
  onSaveFormula: (formula: CustomFormula) => void;
  onDeleteFormula: (id: string) => void;
  onInsertIntoCalculate: (fnCallPrefix: string) => void;
}

export const FormulasPanel: React.FC<FormulasPanelProps> = ({
  scope, history, onSettings, onUseResult, formulasStored,
  formulas,
  angleUnit,
  onSaveFormula,
  onDeleteFormula,
  onInsertIntoCalculate,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [paramsStr, setParamsStr] = useState('');
  const [body, setBody] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [testId, setTestId] = useState<string | null>(null);
  const [testArgs, setTestArgs] = useState<string>('');
  const [testOutput, setTestOutput] = useState<string | null>(null);

  const startNew = () => {
    setEditingId('NEW');
    setName('');
    setParamsStr('');
    setBody('');
    setDescription('');
    setFormError(null);
  };

  const startEdit = (f: CustomFormula) => {
    setEditingId(f.id);
    setName(f.name);
    setParamsStr(f.params.join(', '));
    setBody(f.body);
    setDescription(f.description ?? '');
    setFormError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanName)) {
      setFormError('Name must be a valid identifier (e.g. par, vdiv)');
      return;
    }
    if (formulas.some(f => f.id !== editingId && f.name === cleanName)) {
      setFormError('That formula name is already in use.');
      return;
    }
    const params = paramsStr
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (params.length === 0 || params.some((p) => !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p))) {
      setFormError('Params must be comma-separated identifiers (e.g. a, b)');
      return;
    }
    if (new Set(params).size !== params.length) {
      setFormError('Each parameter needs a different name.');
      return;
    }
    if (!body.trim()) {
      setFormError('Formula body cannot be empty');
      return;
    }

    try {
      const tree = math.parse(normalizeOperators(body));
      tree.traverse(node => {
        if (math.isAssignmentNode(node) || math.isFunctionAssignmentNode(node) ||
          math.isBlockNode(node) || (math.isFunctionNode(node) && node.fn.name === cleanName)) {
          throw new Error();
        }
      });
    } catch {
      setFormError('Enter one valid expression without assignments or self-references.');
      return;
    }
    onSaveFormula({
      id: editingId === 'NEW' ? `formula-${Date.now()}` : editingId!,
      name: cleanName,
      params,
      body: body.trim(),
      description: description.trim() || undefined,
    });
    setEditingId(null);
    setFormError(null);
  };

  const runTest = (f: CustomFormula) => {
    const expr = `${f.name}(${testArgs})`;
    const res = evaluateExpression(expr, angleUnit, 'CALCULATE', {}, formulas);
    setTestOutput(res.isError ? res.errorMessage || 'Error' : `${res.primaryText}${res.polarText ? ` (${res.polarText})` : ''}`);
  };

  return (
    <div className="space-y-2 text-xs font-mono">
      {!formulasStored && <p role="alert" className="text-lab-alpha">Formula changes are only available in this session. Check site storage or free up space.</p>}
      <SmartFormulaFinder
        formulasStored={formulasStored}
        scope={scope} history={history} formulas={formulas} angleUnit={angleUnit}
        onSettings={onSettings} onUseResult={onUseResult} onSaveFormula={onSaveFormula}
      />
      <div className="flex items-center justify-between">
        <span className="text-lab-ink font-semibold">Saved Formulas (in mathjs scope)</span>
        {editingId === null && (
          <button
            type="button"
            onClick={startNew}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-lab-action/30 hover:bg-lab-action/45 text-lab-light border border-lab-ink/40 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>
        )}
      </div>

      {editingId !== null && (
        <form onSubmit={handleSave} className="p-2 rounded bg-lab-deep border border-lab-border/60 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[10px] text-lab-ink">Function Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. vdiv"
                className="w-full px-1.5 py-1 rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] text-lab-ink">Parameters</label>
              <input
                type="text"
                value={paramsStr}
                onChange={(e) => setParamsStr(e.target.value)}
                placeholder="vin, r1, r2"
                className="w-full px-1.5 py-1 rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-lab-ink">Expression</label>
            <input
              type="text"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="(a * b) / (a + b)"
              className="w-full px-1.5 py-1 rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-lab-ink">Note (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Voltage divider"
              className="w-full px-1.5 py-1 rounded bg-lab-bar border border-lab-border/60 text-lab-light outline-none"
            />
          </div>
          {formError && <div className="text-lab-alpha text-[10px]">{formError}</div>}
          <div className="flex justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-lab-frame text-lab-soft cursor-pointer"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1 px-2 py-1 rounded bg-lab-action/40 text-lab-light border border-lab-ink/50 cursor-pointer"
            >
              <Check className="w-3 h-3" /> Save
            </button>
          </div>
        </form>
      )}

      <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
        {formulas.map((f) => (
          <div
            key={f.id}
            className="p-2 rounded bg-lab-deep border border-lab-deep/60 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-lab-soft font-semibold truncate">
                  {f.name}({f.params.join(', ')}) = <span className="text-lab-ink">{f.body}</span>
                </div>
                {f.description && (
                  <div className="text-[10px] text-lab-muted truncate">{f.description}</div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onInsertIntoCalculate(`${f.name}(`)}
                  title={`Insert ${f.name}(${f.params.join(', ')}) into Calculate`}
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-lab-action-hover/20 hover:bg-lab-action-hover/35 text-lab-soft border border-lab-ink/40 text-[10px] cursor-pointer"
                >
                  <ArrowUpRight className="w-3 h-3" /> Insert
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTestId(testId === f.id ? null : f.id);
                    setTestOutput(null);
                  }}
                  title="Quick test"
                  className="p-1 rounded bg-lab-base/15 hover:bg-lab-base/30 text-lab-soft cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(f)}
                  title="Edit"
                  className="p-1 rounded text-lab-ink hover:bg-lab-bar/50 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFormula(f.id)}
                  title="Delete"
                  className="p-1 rounded text-lab-alpha hover:bg-lab-deep/50 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            {testId === f.id && (
              <div className="pt-1 border-t border-lab-deep/50 flex items-center gap-1.5">
                <span className="text-[10px] text-lab-ink shrink-0">{f.name}(</span>
                <input
                  type="text"
                  value={testArgs}
                  onChange={(e) => { setTestArgs(e.target.value); setTestOutput(null); }}
                  placeholder={f.params.join(', ')}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-lab-bar border border-lab-border/60 text-lab-light text-[11px] outline-none placeholder:text-lab-muted"
                />
                <span className="text-[10px] text-lab-ink shrink-0">)</span>
                <button
                  type="button"
                  onClick={() => runTest(f)}
                  className="px-2 py-0.5 rounded bg-lab-base/30 hover:bg-lab-base/45 text-lab-light border border-lab-base/40 text-[10px] cursor-pointer"
                >
                  Eval
                </button>
                {testOutput !== null && (
                  <span className="text-[11px] text-lab-soft font-semibold truncate max-w-[120px]">
                    = {testOutput}
                  </span>
                )}
                <FixPill expression={testArgs} mode={'Comma-separated arguments for '+f.name+'('+f.params.join(',')+')'}
                  error={testOutput && /syntax error|math error/i.test(testOutput)?testOutput:null}
                  onApply={args=>{
                    const call=f.name+'('+args+')';
                    if(!safeScalarExpression(call,formulas.map(item=>item.name)) ||
                      evaluateExpression(call,angleUnit,'CALCULATE',{},formulas).isError)
                      throw new Error('No valid correction was found.');
                    setTestArgs(args);setTestOutput(null);
                  }}/>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
