"use client";

import type { LifecycleStage } from "@/lib/types";
import { STAGE_COLORS } from "./Indicators";

interface SparklineProps {
  values: number[];
  stage?: LifecycleStage;
  width?: number;
  height?: number;
  label?: string;
}

export function Sparkline({
  values,
  stage = "Established",
  width = 84,
  height = 24,
  label = "Mention trajectory",
}: SparklineProps) {
  if (values.length < 2) {
    return (
      <span
        className="inline-flex items-center justify-center font-mono text-xs text-ink-muted"
        style={{ width, height }}
      >
        —
      </span>
    );
  }

  const max = Math.max(...values, 1);
  const min = 0;
  const span = max - min || 1;
  const padX = 2;
  const padY = 3;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - min) / span) * innerH;
    return [x, y] as const;
  });

  const linePath = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const baselineY = (height - padY).toFixed(1);
  const areaPath = `${linePath} L${(padX + innerW).toFixed(1)},${baselineY} L${padX.toFixed(1)},${baselineY} Z`;

  const stroke = STAGE_COLORS[stage];
  const last = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="shrink-0 overflow-visible"
    >
      <path d={areaPath} fill={stroke} fillOpacity={0.07} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={1.35}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={1.8} fill={stroke} />
    </svg>
  );
}
