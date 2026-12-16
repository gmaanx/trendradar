"use client";

import type { LifecycleStage } from "@/lib/types";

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
  width = 104,
  height = 28,
  label = "Mention velocity sparkline",
}: SparklineProps) {
  if (values.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-[10px] text-zinc-600"
        style={{ width, height }}
      >
        —
      </div>
    );
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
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
  const areaPath = `${linePath} L${(padX + innerW).toFixed(1)},${(height - padY).toFixed(1)} L${padX.toFixed(1)},${(height - padY).toFixed(1)} Z`;

  const stroke =
    stage === "Accelerating"
      ? "#34d399"
      : stage === "Emerging"
        ? "#38bdf8"
        : stage === "Declining"
          ? "#f87171"
          : "#a1a1aa";

  const fill =
    stage === "Accelerating"
      ? "rgba(52, 211, 153, 0.14)"
      : stage === "Emerging"
        ? "rgba(56, 189, 248, 0.14)"
        : stage === "Declining"
          ? "rgba(248, 113, 113, 0.12)"
          : "rgba(161, 161, 170, 0.10)";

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
      <path d={areaPath} fill={fill} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={2} fill={stroke} />
    </svg>
  );
}
