import React from 'react';
import {
  Calculator,
  Binary,
  Grid3X3,
  Cpu,
  MoveUpRight,
  Sigma,
  Sparkles,
  FunctionSquare,
  BarChart3,
  Bell,
  Table2,
  ListOrdered,
  Scale,
  Divide,
  LineChart,
  Dices,
  X,
} from 'lucide-react';
import type { CalcMode } from '../engine/types';

interface MenuOverlayProps {
  currentMode: CalcMode;
  onSelectMode: (mode: CalcMode) => void;
  onClose: () => void;
}

const MENU_ITEMS: {
  id: CalcMode;
  num: string;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  badge?: string;
}[] = [
  {
    id: 'CALCULATE',
    num: '1',
    title: 'Calculate',
    subtitle: 'Scientific & Units',
    icon: Calculator,
  },
  {
    id: 'COMPLEX',
    num: '2',
    title: 'Complex',
    subtitle: 'Rect + Polar Dual',
    icon: Sparkles,
  },
  {
    id: 'BASE_N',
    num: '3',
    title: 'Base-N',
    subtitle: 'DEC HEX BIN OCT',
    icon: Binary,
  },
  {
    id: 'MATRIX',
    num: '4',
    title: 'Matrix',
    subtitle: 'Real up to 4×4',
    icon: Grid3X3,
  },
  {
    id: 'COMPLEX_MATRIX',
    num: '5',
    title: 'Complex Matrix',
    subtitle: 'Phasor & AC Nodal',
    icon: Cpu,
    badge: 'PHASOR',
  },
  {
    id: 'VECTOR',
    num: '6',
    title: 'Vector',
    subtitle: '2D/3D Dot & Cross',
    icon: MoveUpRight,
  },
  {
    id: 'EQUATION',
    num: '7',
    title: 'Equation',
    subtitle: 'Simul & Poly Roots',
    icon: Sigma,
  },
  {
    id: 'FORMULAS',
    num: '8',
    title: 'Formulas',
    subtitle: 'Custom Functions',
    icon: FunctionSquare,
    badge: 'CUSTOM',
  },
  {
    id: 'STATISTICS',
    num: '9',
    title: 'Statistics',
    subtitle: '1/2-Var & Reg',
    icon: BarChart3,
  },
  {
    id: 'DISTRIBUTION',
    num: 'A',
    title: 'Distribution',
    subtitle: 'Norm/Binom/Poiss',
    icon: Bell,
  },
  {
    id: 'SPREADSHEET',
    num: 'B',
    title: 'Spreadsheet',
    subtitle: '5×45 Grid',
    icon: Table2,
  },
  {
    id: 'TABLE',
    num: 'C',
    title: 'Table',
    subtitle: 'f(x) & g(x)',
    icon: ListOrdered,
  },
  {
    id: 'INEQUALITY',
    num: 'D',
    title: 'Inequality',
    subtitle: 'Poly deg 2–4',
    icon: Scale,
  },
  {
    id: 'RATIO',
    num: 'E',
    title: 'Ratio',
    subtitle: 'A:B = X:D',
    icon: Divide,
  },
  {
    id: 'GRAPH',
    num: 'F',
    title: 'Graph',
    subtitle: 'Roots & Max/Min',
    icon: LineChart,
    badge: 'INTERACT',
  },
  {
    id: 'MATH_BOX',
    num: 'G',
    title: 'Math Box',
    subtitle: 'Dice & Coin',
    icon: Dices,
  },
];

export const MenuOverlay: React.FC<MenuOverlayProps> = ({
  currentMode,
  onSelectMode,
  onClose,
}) => {
  return (
    <div className="absolute inset-0 z-30 bg-[#08100d]/95 backdrop-blur-sm p-3 flex flex-col justify-between rounded-xl border border-emerald-700/40">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-mono font-bold tracking-wider uppercase text-emerald-300">
          Select Mode (1–9, A–G)
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-emerald-400 hover:bg-emerald-900/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5 flex-1 content-start overflow-y-auto pr-0.5">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectMode(item.id)}
              className={`relative flex flex-col items-center justify-center p-2.5 rounded-lg border text-center transition-all cursor-pointer active:scale-95 ${
                active
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                  : 'bg-[#0e1915] border-emerald-900/50 text-emerald-200/80 hover:border-emerald-600/60 hover:bg-[#13221c]'
              }`}
            >
              <span className="absolute top-1 left-1.5 text-[10px] font-mono text-emerald-500 font-bold">
                {item.num}
              </span>
              {item.badge && (
                <span className="absolute top-1 right-1 px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-violet-500/30 text-violet-200 border border-violet-400/40">
                  {item.badge}
                </span>
              )}
              <Icon className="w-5 h-5 mb-1 mt-1 text-emerald-400" />
              <span className="text-[11px] font-semibold leading-tight">{item.title}</span>
              <span className="text-[9px] text-emerald-500/80 leading-tight mt-0.5">
                {item.subtitle}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
