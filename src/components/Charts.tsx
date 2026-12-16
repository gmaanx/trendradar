"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import {
  formatCompact,
  formatShortDate,
  platformLabel,
  rangeToDays,
} from "@/lib/format";
import type {
  DailyPoint,
  PlatformBreakdownItem,
  TopicSummary,
} from "@/lib/types";
import { ORIGIN_COLORS, PLATFORM_COLORS } from "./Indicators";

const SERIES_PALETTE = ["#52bfb2", "#7ba8d4", "#c89a64", "#9aa5b1"];

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function AnalyticalTooltip({
  active,
  payload,
  label,
  valueFormatter,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  valueFormatter?: (value: number, name: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const visible = payload.filter((entry) => entry.value !== undefined && entry.value !== null);
  if (visible.length === 0) return null;

  return (
    <div className="min-w-[168px] rounded-[8px] border border-line-strong bg-raised px-3 py-2 text-xs shadow-[0_12px_32px_rgba(0,0,0,0.48)]">
      <p className="mb-1.5 border-b border-line-subtle pb-1 font-mono text-[11px] text-ink-muted">
        {label}
      </p>
      <ul className="space-y-1">
        {visible.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const name = String(entry.name ?? entry.dataKey ?? "");
          const formatted = valueFormatter
            ? valueFormatter(val, name)
            : val.toLocaleString("en-US");
          return (
            <li
              key={`${name}-${idx}`}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: entry.color ?? "#52bfb2" }}
                />
                <span className="truncate">{name}</span>
              </span>
              <span className="font-mono font-medium tabular-nums text-ink">
                {formatted}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MomentumOverviewChart({
  timeline,
  topics,
  range,
}: {
  timeline: DailyPoint[];
  topics: TopicSummary[];
  range: string;
}) {
  const [mode, setMode] = useState<"volume" | "topics" | "platform" | "origin">("volume");

  const spanDays = rangeToDays(range);
  const topFour = useMemo(() => topics.slice(0, 4), [topics]);

  const volumeData = useMemo(
    () =>
      timeline.map((d) => ({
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
    [timeline],
  );

  const avgDaily = useMemo(() => {
    if (volumeData.length === 0) return 0;
    const sum = volumeData.reduce((acc, d) => acc + d.mentions, 0);
    return Math.round((sum / volumeData.length) * 10) / 10;
  }, [volumeData]);

  const multiTopicData = useMemo(() => {
    const dates = timeline.map((d) => d.date).slice(-spanDays);
    const topicMaps = topFour.map(
      (t) => new Map(t.timeseries.map((p) => [p.date, p.mentions])),
    );
    return dates.map((date) => {
      const row: Record<string, string | number> = {
        date,
        label: formatShortDate(date),
      };
      topFour.forEach((t, idx) => {
        row[`t${idx}`] = topicMaps[idx].get(date) ?? 0;
      });
      return row;
    });
  }, [timeline, topFour, spanDays]);

  const recentStartIdx = Math.max(0, volumeData.length - 7);
  const recentStartLabel = volumeData.length >= 10 ? volumeData[recentStartIdx]?.label : undefined;
  const recentEndLabel = volumeData[volumeData.length - 1]?.label;

  const hasData = volumeData.some((d) => d.mentions > 0);

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-ink">
            {mode === "volume"
              ? "Daily mention volume"
              : mode === "topics"
                ? "Top four topics over time"
                : mode === "platform"
                  ? "Volume by platform"
                  : "Volume by data origin"}
          </h2>
          <p className="text-xs text-ink-muted">
            {mode === "volume"
              ? `Shaded band marks the recent 7-day scoring window · mean ${avgDaily} posts/day`
              : mode === "topics"
                ? "Daily posts for the four highest-ranked clusters"
                : mode === "platform"
                  ? "Stacked normalized posts across active source channels"
                  : "Provenance split across simulated, imported, and live records"}
          </p>
        </div>

        <SegmentedControl
          label="Chart view mode"
          value={mode}
          onValueChange={(v) => setMode(v as typeof mode)}
          options={[
            { value: "volume", label: "Volume" },
            { value: "topics", label: "Top topics" },
            { value: "platform", label: "Platform" },
            { value: "origin", label: "Origin" },
          ]}
        />
      </div>

      {/* Inline legend for multi-series modes */}
      {mode !== "volume" && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
          {mode === "topics" &&
            topFour.map((topic, idx) => (
              <span key={topic.id} className="inline-flex items-center gap-1.5">
                <span
                  className="h-[2px] w-3 rounded-full"
                  style={{ backgroundColor: SERIES_PALETTE[idx] }}
                />
                <span className="max-w-[180px] truncate">{topic.name}</span>
              </span>
            ))}
          {mode === "platform" &&
            (["reddit", "youtube", "community"] as const).map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: PLATFORM_COLORS[p] }}
                />
                <span>{platformLabel(p)}</span>
              </span>
            ))}
          {mode === "origin" &&
            (["live", "imported", "simulated"] as const).map((o) => (
              <span key={o} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: ORIGIN_COLORS[o] }}
                />
                <span className="capitalize">{o}</span>
              </span>
            ))}
        </div>
      )}

      {!hasData ? (
        <div className="flex h-[240px] items-center justify-center rounded border border-dashed border-line text-xs text-ink-muted">
          No records available in this time range and origin filter
        </div>
      ) : (
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            {mode === "volume" ? (
              <AreaChart
                data={volumeData}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="trSignalWash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#52bfb2" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#52bfb2" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(232,238,245,0.06)"
                  vertical={false}
                />
                {recentStartLabel && recentEndLabel && (
                  <ReferenceArea
                    x1={recentStartLabel}
                    x2={recentEndLabel}
                    fill="rgba(82,191,178,0.05)"
                    strokeOpacity={0}
                  />
                )}
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(232,238,245,0.1)" }}
                  tickLine={false}
                  minTickGap={32}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(232,238,245,0.18)", strokeWidth: 1 }}
                  content={
                    <AnalyticalTooltip
                      valueFormatter={(v) => `${v} posts`}
                    />
                  }
                />
                {avgDaily > 0 && (
                  <ReferenceLine
                    y={avgDaily}
                    stroke="rgba(163,173,184,0.28)"
                    strokeDasharray="3 4"
                  />
                )}
                {recentStartLabel && (
                  <ReferenceLine
                    x={recentStartLabel}
                    stroke="rgba(82,191,178,0.4)"
                    strokeDasharray="2 3"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="mentions"
                  name="Mentions"
                  stroke="#52bfb2"
                  strokeWidth={1.75}
                  fill="url(#trSignalWash)"
                  activeDot={{ r: 3.5, fill: "#52bfb2", stroke: "#0b0d0f", strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : mode === "topics" ? (
              <LineChart
                data={multiTopicData}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(232,238,245,0.06)" vertical={false} />
                {recentStartLabel && recentEndLabel && (
                  <ReferenceArea
                    x1={recentStartLabel}
                    x2={recentEndLabel}
                    fill="rgba(82,191,178,0.04)"
                  />
                )}
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(232,238,245,0.1)" }}
                  tickLine={false}
                  minTickGap={32}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(232,238,245,0.18)", strokeWidth: 1 }}
                  content={
                    <AnalyticalTooltip
                      valueFormatter={(v) => `${v} posts`}
                    />
                  }
                />
                {topFour.map((topic, idx) => (
                  <Line
                    key={topic.id}
                    type="monotone"
                    dataKey={`t${idx}`}
                    name={topic.name}
                    stroke={SERIES_PALETTE[idx]}
                    strokeWidth={idx === 0 ? 2 : 1.4}
                    strokeOpacity={idx === 0 ? 1 : 0.82}
                    dot={false}
                    activeDot={{ r: 3, stroke: "#0b0d0f", strokeWidth: 1.5 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            ) : mode === "platform" ? (
              <BarChart
                data={volumeData}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(232,238,245,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(232,238,245,0.1)" }}
                  tickLine={false}
                  minTickGap={32}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "rgba(232,238,245,0.04)" }}
                  content={<AnalyticalTooltip valueFormatter={(v) => `${v} posts`} />}
                />
                <Bar dataKey="reddit" name="Reddit" stackId="p" fill={PLATFORM_COLORS.reddit} isAnimationActive={false} />
                <Bar dataKey="youtube" name="YouTube" stackId="p" fill={PLATFORM_COLORS.youtube} isAnimationActive={false} />
                <Bar dataKey="community" name="Community" stackId="p" fill={PLATFORM_COLORS.community} isAnimationActive={false} />
                <Bar dataKey="other" name="Other" stackId="p" fill={PLATFORM_COLORS.csv} isAnimationActive={false} />
              </BarChart>
            ) : (
              <BarChart
                data={volumeData}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(232,238,245,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(232,238,245,0.1)" }}
                  tickLine={false}
                  minTickGap={32}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: "#76828f", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "rgba(232,238,245,0.04)" }}
                  content={<AnalyticalTooltip valueFormatter={(v) => `${v} posts`} />}
                />
                <Bar dataKey="simulated" name="Simulated" stackId="o" fill={ORIGIN_COLORS.simulated} isAnimationActive={false} />
                <Bar dataKey="imported" name="Imported" stackId="o" fill={ORIGIN_COLORS.imported} isAnimationActive={false} />
                <Bar dataKey="live" name="Live" stackId="o" fill={ORIGIN_COLORS.live} isAnimationActive={false} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/**
 * Single crisp platform share list — no duplicate competing bar chart.
 */
export function PlatformShareList({
  platforms,
  showEngagement = true,
}: {
  platforms: PlatformBreakdownItem[];
  showEngagement?: boolean;
}) {
  if (platforms.length === 0) {
    return (
      <p className="py-6 text-xs text-ink-muted">No platform records in range</p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-raised">
        {platforms.map((item) => (
          <div
            key={item.platform}
            style={{
              width: `${Math.max(item.sharePct, 1)}%`,
              backgroundColor: PLATFORM_COLORS[item.platform] ?? "#8d97a2",
            }}
            className="h-full border-r border-canvas last:border-r-0"
          />
        ))}
      </div>

      <ul className="divide-y divide-line-subtle">
        {platforms.map((item) => (
          <li
            key={item.platform}
            className="flex items-center justify-between gap-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-[2px]"
                style={{ backgroundColor: PLATFORM_COLORS[item.platform] ?? "#8d97a2" }}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-ink">
                {platformLabel(item.platform)}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-3 font-mono tabular-nums text-ink-muted">
              <span className="whitespace-nowrap">{item.mentions}</span>
              {showEngagement && (
                <span className="hidden min-w-[70px] whitespace-nowrap text-right sm:inline">
                  {formatCompact(item.engagement)} eng
                </span>
              )}
              <span className="w-11 whitespace-nowrap text-right text-ink-secondary">
                {item.sharePct.toFixed(1)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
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

  const boundaryIdx = Math.max(0, chartData.length - recentDays);
  const boundaryLabel = chartData[boundaryIdx]?.label;
  const endLabel = chartData[chartData.length - 1]?.label;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px] bg-[#52bfb2]" />
          Daily mentions (left axis)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[2px] w-3 rounded-full bg-[#7ba8d4]" />
          Raw engagement score (right axis)
        </span>
        <span className="inline-flex items-center gap-1.5 text-ink-muted">
          <span className="h-2 w-3 rounded-[1px] border border-[#52bfb2]/40 bg-[#52bfb2]/10" />
          Recent {recentDays}-day window
        </span>
      </div>

      <div className="h-[268px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
          >
            <CartesianGrid stroke="rgba(232,238,245,0.06)" vertical={false} />
            {boundaryLabel && endLabel && (
              <ReferenceArea
                yAxisId="left"
                x1={boundaryLabel}
                x2={endLabel}
                fill="rgba(82,191,178,0.06)"
              />
            )}
            <XAxis
              dataKey="label"
              tick={{ fill: "#76828f", fontSize: 11 }}
              axisLine={{ stroke: "rgba(232,238,245,0.1)" }}
              tickLine={false}
              minTickGap={28}
              dy={6}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: "#76828f", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              width={36}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fill: "#76828f", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatCompact(Number(v))}
              width={46}
            />
            <Tooltip
              cursor={{ fill: "rgba(232,238,245,0.04)" }}
              content={
                <AnalyticalTooltip
                  valueFormatter={(v, name) =>
                    name === "Engagement" ? formatCompact(v) : `${v} posts`
                  }
                />
              }
            />
            {boundaryLabel && (
              <ReferenceLine
                x={boundaryLabel}
                yAxisId="left"
                stroke="rgba(82,191,178,0.5)"
                strokeDasharray="2 3"
              />
            )}
            <Bar
              yAxisId="left"
              dataKey="mentions"
              name="Mentions"
              fill="#52bfb2"
              fillOpacity={0.78}
              radius={[2, 2, 0, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="engagement"
              name="Engagement"
              stroke="#7ba8d4"
              strokeWidth={1.6}
              dot={false}
              activeDot={{ r: 3, fill: "#7ba8d4", stroke: "#0b0d0f", strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
