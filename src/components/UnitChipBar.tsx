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
    <div className="absolute inset-x-0 bottom-0 z-30 bg-lab-deep/95 backdrop-blur-sm p-2.5 flex flex-col gap-2 rounded-xl border border-lab-ink/45 shadow-lg">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-lab-soft">
          UNIT (SHIFT + OPTN)
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded text-lab-ink hover:bg-lab-bar/50 cursor-pointer"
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
            className="px-2 py-1 rounded bg-lab-bar hover:bg-lab-action/30 border border-lab-border/60 hover:border-lab-ink/60 text-lab-light text-[11px] font-mono cursor-pointer active:scale-95"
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
          className="px-2 py-1 rounded bg-lab-deep/35 hover:bg-lab-accent/20 border border-lab-border/50 hover:border-lab-accent/60 text-lab-soft text-[11px] font-mono cursor-pointer active:scale-95"
        >
          to
        </button>
      </div>

      <div className="text-[9px] font-mono text-lab-muted">
        e.g. 12 V / 4.7 kohm to mA · prefixes p n u m k M G
      </div>
    </div>
  );
};
