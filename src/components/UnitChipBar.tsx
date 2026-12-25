import React from 'react';
import { X } from 'lucide-react';

interface UnitChipBarProps {
  onInsert: (token: string) => void;
  onClose: () => void;
}

const UNIT_CHIPS = [
  { label: 'V', insert: ' V' },
  { label: 'mA', insert: ' mA' },
  { label: 'A', insert: ' A' },
  { label: 'ohm', insert: ' ohm' },
  { label: 'kohm', insert: ' kohm' },
  { label: 'uF', insert: ' uF' },
  { label: 'mH', insert: ' mH' },
  { label: 'Hz', insert: ' Hz' },
  { label: 'W', insert: ' W' },
];

export const UnitChipBar: React.FC<UnitChipBarProps> = ({ onInsert, onClose }) => {
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 bg-[#08100d]/95 backdrop-blur-sm p-2.5 flex flex-col gap-2 rounded-xl border border-teal-500/45 shadow-lg">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-teal-300">
          UNIT (SHIFT + OPTN)
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1">
        {UNIT_CHIPS.map((u) => (
          <button
            key={u.label}
            type="button"
            onClick={() => {
              onInsert(u.insert);
              onClose();
            }}
            className="px-2 py-1 rounded bg-[#0f1c17] hover:bg-teal-600/30 border border-teal-800/60 hover:border-teal-400/60 text-teal-100 text-[11px] font-mono cursor-pointer active:scale-95"
          >
            {u.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            onInsert(' to ');
            onClose();
          }}
          className="px-2 py-1 rounded bg-amber-950/35 hover:bg-amber-500/20 border border-amber-700/50 hover:border-amber-400/60 text-amber-200 text-[11px] font-mono cursor-pointer active:scale-95"
        >
          to
        </button>
      </div>

      <div className="text-[9px] font-mono text-emerald-600/90">
        e.g. 12 V / 4.7 kohm to mA · prefixes p n u m k M G
      </div>
    </div>
  );
};
