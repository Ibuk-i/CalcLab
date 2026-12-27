import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  CONVERSION_CATEGORIES,
  CONVERSIONS_40,
  type ConversionCategory,
} from '../engine/constantsAndConversions';

interface ConvOverlayProps {
  onInsert: (token: string) => void;
  onClose: () => void;
}

const QUICK_ELEC_CHIPS = [
  { label: '→ mA', insert: ' to mA' },
  { label: '→ kohm', insert: ' to kohm' },
  { label: '→ uF', insert: ' to uF' },
  { label: '→ mH', insert: ' to mH' },
  { label: '→ V', insert: ' to V' },
  { label: '→ kW', insert: ' to kW' },
  { label: '→ MHz', insert: ' to MHz' },
  { label: '→ S', insert: ' to S' },
  { label: '→ Wb', insert: ' to Wb' },
  { label: '→ T', insert: ' to T' },
];

export const ConvOverlay: React.FC<ConvOverlayProps> = ({ onInsert, onClose }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ConversionCategory | 'ALL'>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONVERSIONS_40.filter((c) => {
      if (category !== 'ALL' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.num.includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.factor.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="absolute inset-0 z-30 bg-lab-deep/95 backdrop-blur-sm p-3 flex flex-col rounded-xl border border-lab-accent/40">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-lab-soft">
          CONV (40) &amp; Unit Conversions
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-lab-ink hover:bg-lab-bar/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1 mb-1.5">
        {(['ALL', ...CONVERSION_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-1.5 py-0.5 rounded text-[9px] font-mono cursor-pointer border ${
              category === cat
                ? 'bg-lab-accent/25 text-lab-soft border-lab-accent/60'
                : 'bg-lab-bar text-lab-ink border-lab-deep/60 hover:text-lab-soft'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Quick Electrical Unit Chip Bar */}
      <div className="flex flex-wrap gap-1 mb-1.5 pb-1.5 border-b border-lab-deep/50">
        {QUICK_ELEC_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => {
              onInsert(chip.insert);
              onClose();
            }}
            className="px-1.5 py-0.5 rounded bg-lab-bar/40 hover:bg-lab-accent/20 border border-lab-border/50 hover:border-lab-accent/50 text-lab-light text-[10px] font-mono cursor-pointer"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="relative mb-1.5">
        <Search className="w-3.5 h-3.5 text-lab-ink absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 40 conversions (e.g. km, psi, degF, 01)..."
          autoFocus
          className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-lab-bar border border-lab-border/60 text-xs font-mono text-lab-light outline-none focus:border-lab-accent"
        />
      </div>

      <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-1 pr-0.5 content-start">
        {filtered.map((c) => (
          <button
            key={c.num}
            type="button"
            onClick={() => {
              onInsert(c.insert);
              onClose();
            }}
            className="flex items-center justify-between gap-1 px-2 py-1.5 rounded bg-lab-bar hover:bg-lab-accent/15 border border-lab-deep/50 hover:border-lab-accent/50 text-left font-mono cursor-pointer"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] text-lab-accent font-bold shrink-0">{c.num}</span>
              <span className="text-[11px] text-lab-light truncate">{c.label}</span>
            </div>
            <span className="text-[9px] text-lab-ink shrink-0">{c.factor}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
