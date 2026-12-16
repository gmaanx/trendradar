"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompact, formatShortDate, platformLabel } from "@/lib/format";
import type { DailyPoint, PlatformBreakdownItem } from "@/lib/types";

const TOOLTIP_STYLE = {
  backgroundColor: "#111114",
  border: "1px solid #2d2d37",
  borderRadius: "6px",
  fontSize: "12px",
  color: "#f4f4f5",
  padding: "8px 10px",
};

const PLATFORM_COLORS: Record<string, string> = {
  youtube: "#34d399",
  reddit: "#38bdf8",
  community: "#a1a1aa",
  csv: "#c084fc",
};

export function MentionTimelineChart({ data }: { data: DailyPoint[] }) {
  const [mode, setMode] = useState<"total" | "origin" | "platform">("total");

  const chartData = useMemo(
    () =>
      data.map((d) => ({
        date: d.date,
        label: formatShortDate(d.date),
        mentions: d.mentions,
        simulated: d.simulated,
        imported: d.imported,
        live: d.live,
        youtube: d.byPlatform.youtube ?? 0,
        reddit: d.byPlatform.reddit ?? 0,
        community: d.byPlatform.community ?? 0,
        other: Object.entries(d.byPlatform)
          .filter(([k]) => !["youtube", "reddit", "community"].includes(k))
          .reduce((acc, [, v]) => acc + v, 0),
      })),
    [data],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-zinc-100">Mention Volume Over Time</h2>
          <p className="text-xs text-zinc-500">
            Daily normalized records across indexed topics
          </p>
        </div>
        <div
          className="inline-flex rounded border border-line bg-shell p-0.5 text-[11px]"
          role="group"
          aria-label="Chart breakdown mode"
        >
          {(
            [
              ["total", "Total"],
              ["platform", "Platform"],
              ["origin", "Origin"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              aria-pressed={mode === key}
              className={`rounded px-2 py-1 font-medium transition-colors ${
                mode === key
                  ? "bg-surface-elevated text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[205px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {mode === "total" ? (
            <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="trEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1c1c22" strokeDasharray="2 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={{ stroke: "#202027" }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: "#a1a1aa", marginBottom: 4 }}
              />
              <Area
                type="monotone"
                dataKey="mentions"
                name="Mentions"
                stroke="#10b981"
                strokeWidth={1.8}
                fill="url(#trEmeraldFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          ) : mode === "platform" ? (
            <BarChart data={chartData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#1c1c22" strokeDasharray="2 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={{ stroke: "#202027" }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#a1a1aa" }} />
              <Bar dataKey="youtube" name="YouTube" stackId="p" fill="#34d399" isAnimationActive={false} />
              <Bar dataKey="reddit" name="Reddit" stackId="p" fill="#38bdf8" isAnimationActive={false} />
              <Bar dataKey="community" name="Community" stackId="p" fill="#71717a" isAnimationActive={false} />
              <Bar dataKey="other" name="Other / CSV" stackId="p" fill="#a78bfa" isAnimationActive={false} />
            </BarChart>
          ) : (
            <BarChart data={chartData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#1c1c22" strokeDasharray="2 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={{ stroke: "#202027" }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: "#71717a", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#a1a1aa" }} />
              <Bar dataKey="simulated" name="Simulated" stackId="o" fill="#d97706" isAnimationActive={false} />
              <Bar dataKey="imported" name="Imported" stackId="o" fill="#38bdf8" isAnimationActive={false} />
              <Bar dataKey="live" name="Live API" stackId="o" fill="#10b981" isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function PlatformDistributionList({
  platforms,
}: {
  platforms: PlatformBreakdownItem[];
}) {
  if (platforms.length === 0) {
    return <p className="py-8 text-center text-xs text-zinc-500">No platform records in range.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="h-2.5 w-full overflow-hidden rounded-sm bg-zinc-900 flex">
        {platforms.map((item) => (
          <div
            key={item.platform}
            style={{
              width: `${Math.max(item.sharePct, 1)}%`,
              backgroundColor: PLATFORM_COLORS[item.platform] ?? "#71717a",
            }}
            className="h-full border-r border-canvas last:border-r-0"
          />
        ))}
      </div>

      <ul className="divide-y divide-line">
        {platforms.map((item) => (
          <li
            key={item.platform}
            className="flex items-center justify-between gap-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ backgroundColor: PLATFORM_COLORS[item.platform] ?? "#71717a" }}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-zinc-200">
                {platformLabel(item.platform)}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-zinc-400">
              <span>{item.mentions} posts</span>
              <span className="w-11 text-right text-zinc-200">
                {item.sharePct.toFixed(1)}%
              </span>
            </div>
          </li>
        ))}
      </ul>

      <div className="pt-1">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Total Weighted Engagement
        </p>
        <div className="h-[88px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={platforms.map((p) => ({
              name: platformLabel(p.platform),
              platform: p.platform,
              mentions: p.mentions,
              engagement: p.engagement,
            }))}
            layout="vertical"
            margin={{ top: 0, right: 10, left: 4, bottom: 0 }}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={74}
              tick={{ fill: "#a1a1aa", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(value) => [formatCompact(Number(value)), "Engagement"]}
            />
            <Bar dataKey="engagement" radius={[0, 3, 3, 0]} barSize={14} isAnimationActive={false}>
              {platforms.map((p) => (
                <Cell key={p.platform} fill={PLATFORM_COLORS[p.platform] ?? "#71717a"} fillOpacity={0.75} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function TrendHistoryChart({
  timeseries,
  recentDays,
}: {
  timeseries: DailyPoint[];
  recentDays: number;
}) {
  const chartData = useMemo(
    () =>
      timeseries.map((d) => ({
        date: d.date,
        label: formatShortDate(d.date),
        mentions: d.mentions,
        engagement: Math.round(d.engagement),
      })),
    [timeseries],
  );

  const recentBoundaryIdx = Math.max(0, chartData.length - recentDays);
  const boundaryLabel = chartData[recentBoundaryIdx]?.label;

  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#1c1c22" strokeDasharray="2 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#71717a", fontSize: 11 }}
            axisLine={{ stroke: "#202027" }}
            tickLine={false}
            minTickGap={22}
          />
          <YAxis
            yAxisId="left"
            tick={{ fill: "#71717a", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#71717a", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatCompact(Number(v))}
            width={44}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={{ color: "#a1a1aa", marginBottom: 4 }}
            formatter={(value, name) => [
              name === "Engagement" ? formatCompact(Number(value)) : String(value),
              String(name),
            ]}
          />
          {boundaryLabel && (
            <ReferenceLine
              x={boundaryLabel}
              yAxisId="left"
              stroke="#34d399"
              strokeDasharray="3 3"
              strokeOpacity={0.65}
              label={{
                value: `Recent ${recentDays}d`,
                position: "insideTopRight",
                fill: "#34d399",
                fontSize: 10,
              }}
            />
          )}
          <Bar
            yAxisId="left"
            dataKey="mentions"
            name="Mentions"
            fill="#10b981"
            fillOpacity={0.72}
            radius={[2, 2, 0, 0]}
            maxBarSize={18}
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="engagement"
            name="Engagement"
            stroke="#38bdf8"
            strokeWidth={1.6}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
