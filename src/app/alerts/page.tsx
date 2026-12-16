"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { OriginBadge, SeverityBadge } from "@/components/Badges";
import { EmptyState, ErrorBanner, LoadingPanel } from "@/components/States";
import { formatDateTimeUtc } from "@/lib/format";
import type {
  AlertEvent,
  AlertRule,
  AlertRuleType,
  AlertSeverity,
} from "@/lib/types";

interface AlertsResponse {
  rules: AlertRule[];
  alerts: AlertEvent[];
  unacknowledgedCount: number;
}

function ruleSummary(rule: AlertRule): string {
  if (rule.ruleType === "score_threshold") {
    return `Score ≥ ${rule.threshold} (conf ≥ ${rule.minConfidence}%)`;
  }
  if (rule.ruleType === "growth_threshold") {
    return `Growth velocity ≥ +${rule.threshold}% (conf ≥ ${rule.minConfidence}%)`;
  }
  return `Keyword "${rule.keyword}" & recent ≥ ${rule.threshold} (conf ≥ ${rule.minConfidence}%)`;
}

export default function AlertsPage() {
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("all");

  // New rule form state
  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<AlertRuleType>("score_threshold");
  const [threshold, setThreshold] = useState("65");
  const [keyword, setKeyword] = useState("");
  const [minConfidence, setMinConfidence] = useState("45");
  const [severity, setSeverity] = useState<AlertSeverity>("warning");
  const [saving, setSaving] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Alerts | TrendRadar";
  }, []);

  const loadAlerts = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/alerts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load alerts");
      setData(json as AlertsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load alerts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAlerts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAlerts]);

  useEffect(() => {
    const handler = () => void loadAlerts();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadAlerts]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormFeedback(null);
    try {
      const res = await fetch("/api/alerts/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          ruleType,
          threshold: Number(threshold),
          keyword,
          minConfidence: Number(minConfidence),
          severity,
          enabled: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormFeedback(json.error || "Could not create rule.");
        return;
      }
      setName("");
      setKeyword("");
      setFormFeedback(
        `Rule saved and evaluated (${json.newAlerts?.length ?? 0} immediate alert(s) triggered).`,
      );
      await loadAlerts();
      notifyDataChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: AlertRule) => {
    await fetch(`/api/alerts/rules/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    await loadAlerts();
    notifyDataChanged();
  };

  const handleDeleteRule = async (id: number) => {
    await fetch(`/api/alerts/rules/${id}`, { method: "DELETE" });
    await loadAlerts();
    notifyDataChanged();
  };

  const handleAcknowledge = async (alert: AlertEvent) => {
    await fetch(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledged: !alert.acknowledged }),
    });
    await loadAlerts();
    notifyDataChanged();
  };

  const visibleAlerts = (data?.alerts ?? []).filter(
    (a) => severityFilter === "all" || a.severity === severityFilter,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Alerts &amp; Monitoring Rules
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Persistent SQLite rules evaluated automatically after ingestion, replay, or scoring weight updates
          </p>
        </div>
        {data && (
          <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-300">
            {data.unacknowledgedCount} unacknowledged
          </span>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAlerts} />}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Rule builder + active rules */}
        <div className="space-y-4 xl:col-span-5">
          <section className="rounded-md border border-line bg-surface p-4">
            <h2 className="mb-3 text-sm font-medium text-zinc-100">
              Create Alert Rule
            </h2>
            <form onSubmit={handleCreateRule} className="space-y-3">
              <div>
                <label htmlFor="rule-name" className="mb-1 block text-xs text-zinc-400">
                  Rule name
                </label>
                <input
                  id="rule-name"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Clean Energy Breakout"
                  className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="rule-type" className="mb-1 block text-xs text-zinc-400">
                    Condition type
                  </label>
                  <select
                    id="rule-type"
                    value={ruleType}
                    onChange={(e) => {
                      const next = e.target.value as AlertRuleType;
                      setRuleType(next);
                      setThreshold(
                        next === "score_threshold"
                          ? "65"
                          : next === "growth_threshold"
                            ? "150"
                            : "5",
                      );
                    }}
                    className="w-full rounded border border-line-strong bg-shell px-2 py-1.5 text-xs text-zinc-200"
                  >
                    <option value="score_threshold">Trend score ≥</option>
                    <option value="growth_threshold">Growth velocity % ≥</option>
                    <option value="keyword_watch">Keyword match</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rule-severity" className="mb-1 block text-xs text-zinc-400">
                    Severity
                  </label>
                  <select
                    id="rule-severity"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
                    className="w-full rounded border border-line-strong bg-shell px-2 py-1.5 text-xs text-zinc-200"
                  >
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              {ruleType === "keyword_watch" && (
                <div>
                  <label htmlFor="rule-keyword" className="mb-1 block text-xs text-zinc-400">
                    Keyword or phrase
                  </label>
                  <input
                    id="rule-keyword"
                    required
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="e.g. sodium-ion"
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="rule-threshold" className="mb-1 block text-xs text-zinc-400">
                    {ruleType === "score_threshold"
                      ? "Min score (0–100)"
                      : ruleType === "growth_threshold"
                        ? "Min growth (%)"
                        : "Min recent mentions"}
                  </label>
                  <input
                    id="rule-threshold"
                    type="number"
                    required
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                  />
                </div>

                <div>
                  <label htmlFor="rule-confidence" className="mb-1 block text-xs text-zinc-400">
                    Min confidence (%)
                  </label>
                  <input
                    id="rule-confidence"
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={minConfidence}
                    onChange={(e) => setMinConfidence(e.target.value)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Saving rule..." : "Save & Evaluate Rule"}
              </button>

              {formFeedback && (
                <p role="status" className="text-[11px] text-zinc-300">
                  {formFeedback}
                </p>
              )}
            </form>
          </section>

          <section className="rounded-md border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-medium text-zinc-100">
                Configured Rules ({data?.rules.length ?? 0})
              </h2>
            </div>
            {loading && !data ? (
              <div className="p-3">
                <LoadingPanel rows={3} />
              </div>
            ) : !data || data.rules.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No alert rules yet"
                  description="Create a score threshold, growth velocity, or keyword rule above."
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {data.rules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-medium ${
                            rule.enabled ? "text-zinc-100" : "text-zinc-500 line-through"
                          }`}
                        >
                          {rule.name}
                        </span>
                        <SeverityBadge severity={rule.severity} />
                      </div>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {ruleSummary(rule)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleRule(rule)}
                        aria-pressed={rule.enabled}
                        className={`rounded border px-2 py-1 text-[10px] font-medium ${
                          rule.enabled
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : "border-line-strong bg-shell text-zinc-500"
                        }`}
                      >
                        {rule.enabled ? "Enabled" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule.id)}
                        aria-label={`Delete rule ${rule.name}`}
                        className="rounded border border-line bg-shell p-1.5 text-zinc-500 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Alert history */}
        <section className="rounded-md border border-line bg-surface xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Alert History ({visibleAlerts.length})
              </h2>
              <p className="text-xs text-zinc-500">
                Triggered events with metric snapshot and data provenance
              </p>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Filter by severity">
              {(["all", "critical", "warning", "info"] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  aria-pressed={severityFilter === sev}
                  className={`rounded border px-2 py-1 font-mono text-[10px] uppercase ${
                    severityFilter === sev
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      : "border-line bg-shell text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          {loading && !data ? (
            <div className="p-4">
              <LoadingPanel rows={5} />
            </div>
          ) : visibleAlerts.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No alerts match this filter"
                description="Run Demo Replay (+1d) in the top bar or lower a rule threshold to verify live triggering."
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {visibleAlerts.map((alert) => (
                <li
                  key={alert.id}
                  className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-hover/50 ${
                    alert.acknowledged ? "opacity-60" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={alert.severity} />
                      <span className="text-xs font-medium text-zinc-100">
                        {alert.ruleName}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {formatDateTimeUtc(alert.triggeredAt)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {alert.message}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <Link
                        href={`/trends/${alert.topicId}`}
                        className="font-medium text-emerald-400 hover:underline"
                      >
                        Inspect {alert.topicName} →
                      </Link>
                      <span className="text-zinc-600">·</span>
                      {alert.originSummary.includes("simulated") && (
                        <OriginBadge origin="simulated" compact />
                      )}
                      {alert.originSummary.includes("imported") && (
                        <OriginBadge origin="imported" compact />
                      )}
                      {alert.originSummary.includes("live") && (
                        <OriginBadge origin="live" compact />
                      )}
                      <span className="text-[10px] text-zinc-500">
                        {alert.originSummary}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(alert)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium ${
                      alert.acknowledged
                        ? "border-line bg-shell text-zinc-500"
                        : "border-line-strong bg-shell text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300"
                    }`}
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {alert.acknowledged ? "Acknowledged" : "Acknowledge"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
