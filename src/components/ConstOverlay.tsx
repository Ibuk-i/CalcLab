import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  CONSTANT_CATEGORIES,
  CONSTANTS_47,
  type ConstantCategory,
} from '../engine/constantsAndConversions';

interface ConstOverlayProps {
  onInsert: (token: string) => void;
  onClose: () => void;
}

export const ConstOverlay: React.FC<ConstOverlayProps> = ({ onInsert, onClose }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ConstantCategory | 'ALL'>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONSTANTS_47.filter((c) => {
      if (category !== 'ALL' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.num.includes(q) ||
        c.symbol.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.unit.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="absolute inset-0 z-30 bg-[#08100d]/95 backdrop-blur-sm p-3 flex flex-col rounded-xl border border-amber-500/40">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-amber-300">
          CONST (47) — Scientific Constants
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1 mb-1.5">
        {(['ALL', ...CONSTANT_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-1.5 py-0.5 rounded text-[9px] font-mono cursor-pointer border ${
              category === cat
                ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                : 'bg-[#0d1914] text-emerald-500 border-emerald-900/60 hover:text-emerald-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="relative mb-1.5">
        <Search className="w-3.5 h-3.5 text-emerald-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search constant (e.g. h, c0, electron, 28)..."
          autoFocus
          className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-[#0d1914] border border-emerald-800/60 text-xs font-mono text-emerald-100 outline-none focus:border-amber-400"
        />
      </div>

      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
        {filtered.map((c) => (
          <button
            key={c.num}
            type="button"
            onClick={() => {
              onInsert(c.value);
              onClose();
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-[#0e1b16] hover:bg-amber-500/15 border border-emerald-900/50 hover:border-amber-400/50 text-left font-mono cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] text-amber-400 font-bold shrink-0">{c.num}</span>
              <span className="text-xs text-emerald-200 font-bold shrink-0">{c.symbol}</span>
              <span className="text-[11px] text-emerald-400/80 truncate">{c.name}</span>
            </div>
            <span className="text-[10px] text-emerald-100 shrink-0">
              {c.value} {c.unit}
            </span>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="py-4 text-center text-[11px] font-mono text-emerald-700">
            No matching constants.
          </div>
        )}
      </div>
    </div>
  );
};
