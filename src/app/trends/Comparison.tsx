import Link from "next/link";
import { X } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LifecycleIndicator, MetricDelta, OriginSummaryText } from "@/components/Indicators";
import { formatShortDate } from "@/lib/format";
import type { TopicSummary } from "@/lib/types";

const palette = ["#70dfc2", "#89a8ff", "#f3b676", "#df94b1"];

export function Comparison({
  topics,
  days,
  onClose,
}: {
  topics: TopicSummary[];
  days: number;
  onClose: () => void;
}) {
  const series = topics.map((topic) => topic.timeseries.slice(-days));
  const points = series[0].map((point, index) => ({
    label: formatShortDate(point.date),
    values: series.map((row) => row[index]?.mentions ?? 0),
  }));

  return (
    <section id="comparison" aria-labelledby="comparison-title" className="panel p-4 md:p-5">
      <header className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 id="comparison-title" className="panel-title">
            Daily mentions
          </h2>
          <p className="text-xs text-ink-muted">
            {points[0]?.label} – {points.at(-1)?.label} UTC
          </p>
        </div>
        <button
          className="flex size-8 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink"
          aria-label="Close comparison"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 4, right: 18, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
            <XAxis
              dataKey="label"
              stroke="var(--text-muted)"
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              fontSize={11}
              minTickGap={36}
            />
            <YAxis
              allowDecimals={false}
              stroke="var(--text-muted)"
              axisLine={false}
              tickLine={false}
              fontSize={11}
              width={30}
            />
            <Tooltip
              contentStyle={{
                background: "var(--surface-raised)",
                borderColor: "var(--border)",
                borderRadius: 8,
                fontSize: 12,
                maxWidth: "56vw",
                overflowWrap: "anywhere",
              }}
            />
            {topics.map((topic, i) => (
              <Line
                key={topic.id}
                dataKey={`values[${i}]`}
                name={topic.name}
                stroke={palette[i]}
                isAnimationActive={false}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Selected topics compared">
        <table className="w-full whitespace-nowrap text-left text-xs">
          <thead className="text-ink-muted">
            <tr>
              {["Topic", "Stage", "Score", "Velocity", "Confidence", "Total mentions", "Origin"].map(
                (label) => (
                  <th scope="col" key={label} className="py-2 pr-5 font-medium">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {topics.map((topic, i) => (
              <tr className="border-t border-line [&>*]:py-2.5 [&>*]:pr-5" key={topic.id}>
                <th scope="row" className="font-medium">
                  <Link
                    className="flex items-center gap-2 hover:underline"
                    style={{ color: palette[i] }}
                    href={`/trends/${topic.id}`}
                  >
                    <span className="h-0.5 w-3 bg-current" />
                    {topic.name}
                  </Link>
                </th>
                <td>
                  <LifecycleIndicator stage={topic.lifecycle} />
                </td>
                <td>{topic.trendScore.toFixed(1)}</td>
                <td>
                  <MetricDelta value={topic.growthVelocity} />
                </td>
                <td>{topic.confidence.toFixed(1)}%</td>
                <td>{topic.mentionCount}</td>
                <td>
                  <OriginSummaryText origins={topic.origins} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
