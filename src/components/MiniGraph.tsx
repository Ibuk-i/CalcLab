import React, { useEffect, useState } from 'react';
import {
  compileGraphCurve,
  niceStep,
  toSvgX,
  toSvgY,
  type GraphView,
} from '../engine/graphEngine';
import { detectExpressionVariables } from '../engine/mathEngine';
import type { AngleUnit, CustomFormula, VariableScope } from '../engine/types';

interface MiniGraphProps {
  expression: string;
  angleUnit: AngleUnit;
  scope: VariableScope;
  formulas: CustomFormula[];
  enabled: boolean;
}

interface MiniPlot {
  angleUnit: AngleUnit;
  view: GraphView;
  path: string;
  vGrid: number[];
  hGrid: number[];
}

const WIDTH = 320;
const HEIGHT = 100;
const SAMPLES = 600;
const DEBOUNCE_MS = 120;

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
}

function buildPlot(
  expression: string,
  angleUnit: AngleUnit,
  scope: VariableScope,
  formulas: CustomFormula[]
): Omit<MiniPlot, 'angleUnit'> | null {
  const curve = compileGraphCurve('f', expression, angleUnit, scope, formulas);
  if (!curve) return null;

  const xMin = angleUnit === 'DEG' ? -360 : -2 * Math.PI;
  const xMax = angleUnit === 'DEG' ? 360 : 2 * Math.PI;
  const xs = Array.from({ length: SAMPLES + 1 }, (_, i) => xMin + (i / SAMPLES) * (xMax - xMin));
  const ys = xs.map((x) => {
    try {
      const y = curve.evaluate(x);
      return y !== null && Number.isFinite(y) && Math.abs(y) < 1e6 ? y : null;
    } catch {
      return null;
    }
  });

  const finite = ys.filter((y): y is number => y !== null).sort((a, b) => a - b);
  if (finite.length < 3) return null;

  // Robust y fit: percentiles ignore narrow asymptote spikes (tan x, 1/x)
  // so the visible branches are not flattened.
  const lo = quantile(finite, 0.08);
  const hi = quantile(finite, 0.92);
  const pad = Math.min(1e4, Math.max((hi - lo) * 0.15, 0.5));
  const view: GraphView = {
    xMin,
    xMax,
    yMin: Math.min(0, lo - pad),
    yMax: Math.max(0, hi + pad),
  };

  const ySpan = view.yMax - view.yMin;
  const clipLow = view.yMin - ySpan * 0.4;
  const clipHigh = view.yMax + ySpan * 0.4;
  const jumpLimit = ySpan * 0.8;

  let path = '';
  let penDown = false;
  let prevY: number | null = null;
  for (let i = 0; i <= SAMPLES; i++) {
    const y = ys[i];
    if (
      y === null ||
      y < clipLow ||
      y > clipHigh ||
      (penDown && prevY !== null && Math.abs(y - prevY) > jumpLimit)
    ) {
      penDown = false;
      prevY = null;
      continue;
    }
    const sx = toSvgX(xs[i], view, WIDTH).toFixed(1);
    const sy = toSvgY(y, view, HEIGHT).toFixed(1);
    path += `${penDown ? 'L' : 'M'}${sx},${sy} `;
    penDown = true;
    prevY = y;
  }
  if (!path) return null;

  const xStep = niceStep(xMax - xMin, 6);
  const yStep = niceStep(ySpan, 4);
  const vGrid: number[] = [];
  const hGrid: number[] = [];
  for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax + xStep * 0.01; x += xStep) {
    if (Math.abs(x) > xStep * 0.01 && vGrid.length < 24) vGrid.push(x);
  }
  for (let y = Math.ceil(view.yMin / yStep) * yStep; y <= view.yMax + yStep * 0.01; y += yStep) {
    if (Math.abs(y) > yStep * 0.01 && hGrid.length < 24) hGrid.push(y);
  }

  return { view, path, vGrid, hGrid };
}

function hasX(expression: string): boolean {
  return Boolean(expression.trim()) && detectExpressionVariables(expression).includes('x');
}

/** Faint live plot behind the LCD expression/result, silently blank on invalid input. */
export const MiniGraph: React.FC<MiniGraphProps> = ({
  expression,
  angleUnit,
  scope,
  formulas,
  enabled,
}) => {
  const [plot, setPlot] = useState<MiniPlot | null>(null);
  const active = enabled && hasX(expression);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      try {
        const built = buildPlot(expression, angleUnit, scope, formulas);
        setPlot(built ? { ...built, angleUnit } : null);
      } catch {
        setPlot(null);
      }
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [active, expression, angleUnit, scope, formulas]);

  if (!active || !plot || plot.angleUnit !== angleUnit) return null;

  const { view, path, vGrid, hGrid } = plot;
  const axisX = view.xMin <= 0 && view.xMax >= 0 ? toSvgX(0, view, WIDTH) : null;
  const axisY = view.yMin <= 0 && view.yMax >= 0 ? toSvgY(0, view, HEIGHT) : null;

  return (
    <svg
      className="cl-lcd-plot"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g className="cl-lcd-plot-grid">
        {vGrid.map((x, idx) => (
          <line key={`v${idx}`} x1={toSvgX(x, view, WIDTH)} y1={0} x2={toSvgX(x, view, WIDTH)} y2={HEIGHT} />
        ))}
        {hGrid.map((y, idx) => (
          <line key={`h${idx}`} x1={0} y1={toSvgY(y, view, HEIGHT)} x2={WIDTH} y2={toSvgY(y, view, HEIGHT)} />
        ))}
      </g>
      {axisX !== null && <line className="cl-lcd-plot-axis" x1={axisX} y1={0} x2={axisX} y2={HEIGHT} />}
      {axisY !== null && <line className="cl-lcd-plot-axis" x1={0} y1={axisY} x2={WIDTH} y2={axisY} />}
      <path className="cl-lcd-plot-curve" d={path} />
    </svg>
  );
};
