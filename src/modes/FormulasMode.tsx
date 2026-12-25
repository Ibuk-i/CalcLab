import React, { useState } from 'react';
import { Pencil, Play, Plus, Trash2, ArrowUpRight, Check, X } from 'lucide-react';
import { evaluateExpression } from '../engine/mathEngine';
import type { AngleUnit, CustomFormula } from '../engine/types';

interface FormulasPanelProps {
  formulas: CustomFormula[];
  angleUnit: AngleUnit;
  onSaveFormula: (formula: CustomFormula) => void;
  onDeleteFormula: (id: string) => void;
  onInsertIntoCalculate: (fnCallPrefix: string) => void;
}

export const FormulasPanel: React.FC<FormulasPanelProps> = ({
  formulas,
  angleUnit,
  onSaveFormula,
  onDeleteFormula,
  onInsertIntoCalculate,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [paramsStr, setParamsStr] = useState('a, b');
  const [body, setBody] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [testId, setTestId] = useState<string | null>(null);
  const [testArgs, setTestArgs] = useState<string>('10, 20');
  const [testOutput, setTestOutput] = useState<string | null>(null);

  const startNew = () => {
    setEditingId('NEW');
    setName('');
    setParamsStr('a, b');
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
    const params = paramsStr
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (params.length === 0 || params.some((p) => !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p))) {
      setFormError('Params must be comma-separated identifiers (e.g. a, b)');
      return;
    }
    if (!body.trim()) {
      setFormError('Formula body cannot be empty');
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
      <div className="flex items-center justify-between">
        <span className="text-emerald-400 font-semibold">Saved Formulas (in mathjs scope)</span>
        {editingId === null && (
          <button
            type="button"
            onClick={startNew}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600/45 text-emerald-100 border border-emerald-500/40 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>
        )}
      </div>

      {editingId !== null && (
        <form onSubmit={handleSave} className="p-2 rounded bg-[#07100c] border border-emerald-700/60 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[10px] text-emerald-500">Function Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. vdiv"
                className="w-full px-1.5 py-1 rounded bg-[#0b1612] border border-emerald-800/60 text-emerald-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] text-emerald-500">Parameters</label>
              <input
                type="text"
                value={paramsStr}
                onChange={(e) => setParamsStr(e.target.value)}
                placeholder="vin, r1, r2"
                className="w-full px-1.5 py-1 rounded bg-[#0b1612] border border-emerald-800/60 text-emerald-100 outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-emerald-500">Expression</label>
            <input
              type="text"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="(a * b) / (a + b)"
              className="w-full px-1.5 py-1 rounded bg-[#0b1612] border border-emerald-800/60 text-emerald-100 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-emerald-500">Note (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Voltage divider"
              className="w-full px-1.5 py-1 rounded bg-[#0b1612] border border-emerald-800/60 text-emerald-100 outline-none"
            />
          </div>
          {formError && <div className="text-rose-400 text-[10px]">{formError}</div>}
          <div className="flex justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-600/40 text-emerald-100 border border-emerald-500/50 cursor-pointer"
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
            className="p-2 rounded bg-[#07100c] border border-emerald-900/60 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-emerald-200 font-semibold truncate">
                  {f.name}({f.params.join(', ')}) = <span className="text-emerald-400">{f.body}</span>
                </div>
                {f.description && (
                  <div className="text-[10px] text-emerald-600 truncate">{f.description}</div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onInsertIntoCalculate(`${f.name}(`)}
                  title={`Insert ${f.name}(${f.params.join(', ')}) into Calculate`}
                  className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-500/40 text-[10px] cursor-pointer"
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
                  className="p-1 rounded bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(f)}
                  title="Edit"
                  className="p-1 rounded text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFormula(f.id)}
                  title="Delete"
                  className="p-1 rounded text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            {testId === f.id && (
              <div className="pt-1 border-t border-emerald-900/50 flex items-center gap-1.5">
                <span className="text-[10px] text-emerald-500 shrink-0">{f.name}(</span>
                <input
                  type="text"
                  value={testArgs}
                  onChange={(e) => setTestArgs(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0b1612] border border-emerald-800/60 text-emerald-100 text-[11px] outline-none"
                />
                <span className="text-[10px] text-emerald-500 shrink-0">)</span>
                <button
                  type="button"
                  onClick={() => runTest(f)}
                  className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/45 text-sky-100 border border-sky-500/40 text-[10px] cursor-pointer"
                >
                  Eval
                </button>
                {testOutput !== null && (
                  <span className="text-[11px] text-emerald-300 font-semibold truncate max-w-[120px]">
                    = {testOutput}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
