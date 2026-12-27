import { useState } from 'react';
import { Compass, Sparkles, X } from 'lucide-react';
import { useAiRequest } from '../hooks/useAiRequest';
import { getPhasorSummary, type PhasorSummary } from '../lib/aiHelper';
import { polar, phaseArc, type Phasor } from '../lib/phasors';

interface Props {
  phasors: Phasor[];
  title?: string;
  showAngleArc?: boolean;
}

const colors = ['#5eead4', '#fbbf24', '#c4b5fd', '#fb7185', '#7dd3fc', '#bef264'];
const pill =
  'inline-flex items-center gap-1 rounded-full border border-lab-ink/35 bg-lab-action/60 hover:bg-lab-action-hover text-lab-ink text-[11px] font-semibold py-1 px-2 cursor-pointer disabled:opacity-60';
const fmt = (n: number, digits = 6) => Number(n.toPrecision(digits)).toString();

export function PhasorToggle({ button, ...props }: Props & { button: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1 text-left">
      <button type="button" className={pill} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X size={12} /> : <Compass size={12} />} {button}
      </button>
      {open && <PhasorDiagram {...props} />}
    </div>
  );
}

export function PhasorDiagram(props: Props) {
  return <Plot key={JSON.stringify(props)} {...props} />;
}

function Plot({ phasors, title = 'Phasors', showAngleArc = true }: Props) {
  const [selected, select] = useState<number | null>(null);
  const [summary, setSummary] = useState<PhasorSummary | null>(null);
  const { request, busy, error } = useAiRequest();
  const points = phasors.map((p, i) => ({
    ...p,
    ...polar(p),
    color: p.color || colors[i % colors.length],
    i,
  }));
  if (!points.length || points.some((p) => !Number.isFinite(p.magnitude)))
    return <p className="text-xs text-lab-soft">No finite phasor data to plot.</p>;
  const max = Math.max(...points.map((p) => p.magnitude)) || 1;
  const arc = showAngleArc && phaseArc(points);
  const focus = selected === null ? null : points[selected];
  function explain() {
    void request(
      (signal) =>
        getPhasorSummary(
          points.map(({ label, magnitude, angleDeg }) => ({ label, magnitude, angleDeg })),
          title,
          signal,
        ),
      setSummary,
    );
  }
  return (
    <section className="mt-1.5 rounded-lg border border-lab-border/50 bg-lab-deep p-2 text-left text-[11px] text-lab-ink">
      <header className="flex items-center justify-between gap-2">
        <strong>{title}</strong>
        {summary ? (
          <button type="button" className={pill} onClick={() => setSummary(null)}>
            Hide summary
          </button>
        ) : (
          <button type="button" className={pill} disabled={busy} onClick={explain}>
            <Sparkles size={12} />
            {busy ? 'Explaining…' : error ? 'Retry' : 'Explain'}
          </button>
        )}
      </header>
      <div className="mt-1 rounded-md bg-[#0b1721] text-slate-200 p-1 [text-shadow:none]">
        <svg
          viewBox="-150 -128 300 256"
          className="mx-auto w-full max-w-[318px]"
          aria-label={title + ' in the complex plane'}
          role="img"
        >
          {[1, 2, 3, 4].map((n) => (
            <g key={n}>
              <circle r={n * 26} fill="none" stroke="currentColor" opacity=".16" />
              <text
                x={-n * 26 * 0.707}
                y={n * 26 * 0.707 + 3}
                fontSize="9"
                textAnchor="middle"
                fill="#a6bacb"
                stroke="#0b1721"
                strokeWidth="3"
                paintOrder="stroke"
              >
                {fmt(max * (n / 4), 3)}
              </text>
            </g>
          ))}
          <path
            d="M-119 0H119l-5 -3m5 3l-5 3 M0 116V-116l-3 5m3 -5l3 5"
            fill="none"
            stroke="currentColor"
            opacity=".55"
          />
          <g fontSize="11" fill="currentColor">
            <text x="125" y="4">
              Re
            </text>
            <text x="7" y="-111">
              Im
            </text>
          </g>
          {arc && <path d={arc.path} stroke="#fff" fill="none" strokeDasharray="3 2" strokeWidth="1.6" />}
          {[...points]
            .sort((a, b) => Number(a === focus) - Number(b === focus) || b.magnitude - a.magnitude)
            .map((p) => {
              const r = (p.magnitude / max) * 104;
              const head = Math.min(9, r * 0.55);
              return (
                <g
                  key={p.i}
                  transform={`rotate(${-p.angleDeg})`}
                  className="cursor-pointer"
                  onMouseEnter={() => select(p.i)}
                  onClick={() => select(p.i)}
                  opacity={focus && focus !== p ? 0.48 : 1}
                >
                  <path d={`M0 0H${r}`} stroke="transparent" strokeWidth="16" strokeLinecap="round" />
                  <path d={`M0 0H${r - head * 0.65}`} stroke={p.color} strokeWidth={focus === p ? 3 : 2} />
                  {r < 3 ? (
                    <circle cx={r} r="3" fill={p.color} />
                  ) : (
                    <path d={`M${r} 0l${-head} ${head * 0.46}v${-head * 0.92}Z`} fill={p.color} />
                  )}
                </g>
              );
            })}
        </svg>
        {arc && (
          <div className="text-center tabular-nums">
            {points.length === 2
              ? 'φ (' + points[1].label + ' − ' + points[0].label + ')'
              : 'θ (' + points[0].label + ')'}{' '}
            = {fmt(arc.delta)}°
          </div>
        )}
        <div className="mt-1 flex flex-wrap justify-center gap-1">
          {points.map((p) => (
            <button
              type="button"
              key={p.i}
              onMouseEnter={() => select(p.i)}
              onFocus={() => select(p.i)}
              onClick={() => select(p.i)}
              aria-pressed={p === focus}
              style={{ color: p.color }}
              className="rounded border border-current/30 px-2 py-1 aria-pressed:bg-white/10 cursor-pointer break-all"
            >
              {p.label}: {fmt(p.magnitude)}
              {p.unit && ' ' + p.unit} ∠ {p.magnitude ? fmt(p.angleDeg) + '°' : 'undefined'}
            </button>
          ))}
        </div>
        {focus ? (
          <div role="status" className="mt-1 rounded bg-white/10 p-1.5 break-words tabular-nums">
            <button
              type="button"
              className="float-right p-1"
              aria-label="Close details"
              onClick={() => select(null)}
            >
              <X size={12} />
            </button>
            <strong>{focus.label}</strong> = {focus.real} {focus.imag < 0 ? '−' : '+'} {Math.abs(focus.imag)}i{' '}
            {focus.unit}
            <div>
              Polar {focus.magnitude} ∠ {focus.magnitude ? focus.angleDeg + '°' : 'undefined'} {focus.unit}
            </div>
            <div>
              Magnitude {focus.magnitude} {focus.unit}
            </div>
          </div>
        ) : (
          <p className="py-1 text-center text-slate-400">Tap an arrow or label for details</p>
        )}
      </div>
      {error && (
        <p className="mt-1" role="alert">
          {error}
        </p>
      )}
      {summary && (
        <div role="status" className="mt-2 rounded bg-lab-action/50 p-2 leading-relaxed">
          <strong>{summary.circuitType}</strong> · {summary.phaseRelation}
          {summary.powerFactor && ' · ' + summary.powerFactor}
          <div>{summary.takeaway}</div>
        </div>
      )}
    </section>
  );
}
