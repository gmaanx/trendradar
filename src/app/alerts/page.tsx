"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
import {
  Dialog,
  DialogContent,
} from "@/components/arc/dialog/dialog";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Switch } from "@/components/arc/switch/switch";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { SeverityIndicator } from "@/components/Indicators";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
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
    return `Score ≥ ${rule.threshold} · confidence ≥ ${rule.minConfidence}%`;
  }
  if (rule.ruleType === "growth_threshold") {
    return `Velocity ≥ +${rule.threshold}% · confidence ≥ ${rule.minConfidence}%`;
  }
  return `Keyword "${rule.keyword}" · recent ≥ ${rule.threshold} · conf ≥ ${rule.minConfidence}%`;
}

export default function AlertsPage() {
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);

  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<AlertRuleType>("score_threshold");
  const [threshold, setThreshold] = useState("65");
  const [keyword, setKeyword] = useState("");
  const [minConfidence, setMinConfidence] = useState("45");
  const [severity, setSeverity] = useState<AlertSeverity>("warning");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Alerts · TrendRadar";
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
    setBanner(null);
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
        setBanner(json.error || "Could not create alert rule.");
        return;
      }
      setName("");
      setKeyword("");
      setDialogOpen(false);
      setBanner(
        `Saved "${json.rule?.name ?? "rule"}" — ${json.newAlerts?.length ?? 0} immediate alert(s) triggered.`,
      );
      await loadAlerts();
      notifyDataChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: AlertRule, enabled: boolean) => {
    await fetch(`/api/alerts/rules/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            Alerts
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Persistent SQLite rules evaluated after ingestion, demo replay, and scoring updates
            {data && (
              <>
                {" · "}
                <span className="font-mono tabular-nums text-ink-secondary">
                  {data.unacknowledgedCount} open
                </span>
              </>
            )}
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
          New rule
        </Button>
      </div>

      {banner && (
        <div
          role="status"
          className="rounded-[8px] border border-line bg-surface px-4 py-2.5 text-xs text-ink-secondary"
        >
          {banner}
        </div>
      )}

      {/* UIArc Dialog for rule creation */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title="Create monitoring rule"
          description="Rules persist in SQLite and are evaluated against all currently indexed topic clusters."
        >
          <form onSubmit={handleCreateRule} className="space-y-4">
            <div>
              <label
                htmlFor="rule-name"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Rule name
              </label>
              <input
                id="rule-name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Clean energy breakout"
                className="tr-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Condition type"
                value={ruleType}
                onValueChange={(v) => {
                  const next = v as AlertRuleType;
                  setRuleType(next);
                  setThreshold(
                    next === "score_threshold"
                      ? "65"
                      : next === "growth_threshold"
                        ? "150"
                        : "5",
                  );
                }}
                options={[
                  { value: "score_threshold", label: "Trend score ≥" },
                  { value: "growth_threshold", label: "Velocity % ≥" },
                  { value: "keyword_watch", label: "Keyword match" },
                ]}
              />

              <Select
                label="Severity"
                value={severity}
                onValueChange={(v) => setSeverity(v as AlertSeverity)}
                options={[
                  { value: "info", label: "Note" },
                  { value: "warning", label: "Warning" },
                  { value: "critical", label: "Critical" },
                ]}
              />
            </div>

            {ruleType === "keyword_watch" && (
              <div>
                <label
                  htmlFor="rule-keyword"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Keyword or phrase
                </label>
                <input
                  id="rule-keyword"
                  required
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="sodium-ion"
                  className="tr-input"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rule-threshold"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  {ruleType === "score_threshold"
                    ? "Min score (0–100)"
                    : ruleType === "growth_threshold"
                      ? "Min velocity (%)"
                      : "Min recent mentions"}
                </label>
                <input
                  id="rule-threshold"
                  type="number"
                  required
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="tr-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="rule-confidence"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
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
                  className="tr-input font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={saving}>
                Save and evaluate
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {error && <ErrorBanner message={error} onRetry={loadAlerts} />}

      {loading && !data ? (
        <LoadingRows rows={7} label="Loading alerts" />
      ) : data ? (
        <div className="grid grid-cols-1 gap-8 border-t border-line pt-6 xl:grid-cols-12">
          {/* Left rules ledger */}
          <section className="xl:col-span-5 xl:border-r xl:border-line xl:pr-8">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium text-ink">
                Configured rules ({data.rules.length})
              </h2>
              <span className="text-xs text-ink-muted">Toggle to pause</span>
            </div>

            {data.rules.length === 0 ? (
              <EmptyState
                title="No alert rules configured"
                description="Create a score threshold, velocity, or keyword rule to track emerging changes."
                action={
                  <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
                    Create first rule
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-line-subtle">
                {data.rules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start justify-between gap-4 py-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`text-xs font-medium ${
                            rule.enabled ? "text-ink" : "text-ink-muted line-through"
                          }`}
                        >
                          {rule.name}
                        </span>
                        <SeverityIndicator severity={rule.severity} />
                      </div>
                      <p className="font-mono text-[11px] text-ink-muted">
                        {ruleSummary(rule)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) =>
                          void handleToggleRule(rule, checked)
                        }
                        aria-label={`Toggle rule ${rule.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleDeleteRule(rule.id)}
                        aria-label={`Delete rule ${rule.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-muted transition-colors hover:bg-raised hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Right triage history */}
          <section className="xl:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <h2 className="text-sm font-medium text-ink">
                  Alert history ({visibleAlerts.length})
                </h2>
              </div>
              <SegmentedControl
                label="Filter alerts by severity"
                value={severityFilter}
                onValueChange={setSeverityFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "critical", label: "Critical" },
                  { value: "warning", label: "Warning" },
                  { value: "info", label: "Note" },
                ]}
              />
            </div>

            {visibleAlerts.length === 0 ? (
              <EmptyState
                title="No alerts match this severity"
                description="Switch to All or advance demo replay from the top bar to generate new events."
              />
            ) : (
              <ul className="divide-y divide-line-subtle">
                {visibleAlerts.map((alert) => (
                  <li
                    key={alert.id}
                    className={`flex flex-wrap items-start justify-between gap-4 py-3.5 transition-opacity ${
                      alert.acknowledged ? "opacity-55" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <SeverityIndicator severity={alert.severity} />
                        <span className="font-medium text-ink">
                          {alert.ruleName}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                          {formatDateTimeUtc(alert.triggeredAt)}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {alert.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-ink-muted">
                        <Link
                          href={`/trends/${alert.topicId}`}
                          className="font-medium text-signal hover:underline"
                        >
                          Inspect {alert.topicName}
                        </Link>
                        <span>·</span>
                        <span>{alert.originSummary}</span>
                      </div>
                    </div>

                    <Button
                      variant={alert.acknowledged ? "ghost" : "secondary"}
                      size="sm"
                      onClick={() => void handleAcknowledge(alert)}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                      {alert.acknowledged ? "Acknowledged" : "Acknowledge"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
