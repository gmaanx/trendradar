"use client";

import { AlertTriangle, Check, Info, OctagonAlert, Plus, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/arc/dialog/dialog";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Switch } from "@/components/arc/switch/switch";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { SeverityIndicator } from "@/components/Indicators";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import { formatDateTimeUtc } from "@/lib/format";
import type { AlertEvent, AlertRule, AlertRuleType, AlertSeverity } from "@/lib/types";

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
    return `Velocity ≥ ${rule.threshold >= 0 ? "+" : ""}${rule.threshold}% · confidence ≥ ${rule.minConfidence}%`;
  }
  return `Keyword "${rule.keyword}" · recent ≥ ${rule.threshold} · confidence ≥ ${rule.minConfidence}%`;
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
  const [ackState, setAckState] = useState("all");
  const [pendingDelete, setPendingDelete] = useState<AlertRule | null>(null);
  const [failed, setFailed] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const loadId = useRef(0);

  useEffect(() => {
    document.title = "Alerts · TrendRadar";
  }, []);

  const loadAlerts = useCallback(async () => {
    const id = ++loadId.current;
    setError(null);
    try {
      const res = await fetch("/api/alerts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load alerts");
      if (id === loadId.current) setData(json as AlertsResponse);
    } catch (err) {
      if (id === loadId.current) setError(err instanceof Error ? err.message : "Failed to load alerts");
    } finally {
      if (id === loadId.current) setLoading(false);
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

  const update = async (
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    body: object | undefined,
    success: string,
  ) => {
    setSaving(true);
    setBanner(null);
    setFailed(false);
    try {
      const res = await fetch(`/api/alerts/${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save. Try again.");
      if (method === "POST") {
        setName("");
        setKeyword("");
        setDialogOpen(false);
      }
      setPendingDelete(null);
      const count = json.newAlerts?.length;
      setBanner(count ? `${success} ${count} new ${count === 1 ? "alert" : "alerts"}.` : success);
      notifyDataChanged();
    } catch (err) {
      setFailed(true);
      setBanner(err instanceof Error ? err.message : "Update failed. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    void update(
      "rules",
      "POST",
      {
        name,
        ruleType,
        threshold: Number(threshold),
        keyword: ruleType === "keyword_watch" ? keyword : "",
        minConfidence: Number(minConfidence),
        severity,
        enabled: true,
      },
      `Saved “${name}” and checked all topics.`,
    );
  };

  const visibleAlerts = (data?.alerts ?? []).filter(
    (a) =>
      (severityFilter === "all" || a.severity === severityFilter) &&
      (ackState === "all" || (ackState === "open" ? !a.acknowledged : a.acknowledged)),
  );
  const feedback =
    banner &&
    (failed ? (
      <ErrorBanner message={banner} />
    ) : (
      <p role="status" className="text-sm text-signal [overflow-wrap:anywhere]">
        {banner}
      </p>
    ));

  return (
    <div className="space-y-5">
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (saving) return;
          setBanner(null);
          setDialogOpen(open);
        }}
      >
        <div className="page-head">
          <div>
            <h1>Alerts</h1>
            <p>
              {data
                ? `${data.unacknowledgedCount} open · ${data.rules.filter((r) => r.enabled).length} active rules`
                : "Review the topics that triggered your rules."}
            </p>
          </div>
          <DialogTrigger asChild>
            <Button variant="primary" size="md" disabled={saving}>
              <Plus size={16} aria-hidden="true" /> New rule
            </Button>
          </DialogTrigger>
        </div>

        <DialogContent
          title="Create monitoring rule"
          description="We check all topics when you save, then check again after each data or scoring update."
        >
          <form onSubmit={handleCreateRule} className="space-y-4">
            <div>
              <label htmlFor="rule-name" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Rule name
              </label>
              <input
                id="rule-name"
                required
                minLength={2}
                maxLength={100}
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
                  setThreshold(next === "score_threshold" ? "65" : next === "growth_threshold" ? "150" : "5");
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
                <label htmlFor="rule-keyword" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Keyword or phrase
                </label>
                <input
                  id="rule-keyword"
                  maxLength={80}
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
                  min={ruleType === "growth_threshold" ? -100 : ruleType === "keyword_watch" ? 1 : 0}
                  max={ruleType === "score_threshold" ? 100 : 10000}
                  step={ruleType === "keyword_watch" ? 1 : "any"}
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

            {feedback}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setDialogOpen(false);
                  setBanner(null);
                }}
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

      <Dialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setPendingDelete(null);
            setBanner(null);
          }
        }}
      >
        <DialogContent
          title="Delete rule?"
          description={`“${pendingDelete?.name}” will stop tracking topics. Existing alerts stay in your history.`}
        >
          {feedback}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="px-3 text-ink-secondary hover:text-ink"
              disabled={saving}
              onClick={() => {
                setPendingDelete(null);
                setBanner(null);
              }}
            >
              Cancel
            </button>
            <Button
              variant="danger"
              loading={saving}
              onClick={() => {
                if (pendingDelete)
                  void update(`rules/${pendingDelete.id}`, "DELETE", undefined, "Rule deleted.");
              }}
            >
              Delete rule
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {error && <ErrorBanner message={error} onRetry={loadAlerts} />}
      {!dialogOpen && !pendingDelete && feedback}

      {loading && !data ? (
        <LoadingRows rows={7} label="Loading alerts" />
      ) : data ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,32%)]">
          <section className="panel min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
              <h2 className="panel-title">Alert history</h2>
              <a href="#rules" className="ml-auto text-xs text-signal hover:underline xl:hidden">
                Manage rules
              </a>
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto">
                <SegmentedControl
                  className="max-sm:w-full"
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
                <div className="w-full sm:w-36">
                  <Select
                    label="Status"
                    hideLabel
                    value={ackState}
                    onValueChange={setAckState}
                    options={[
                      { value: "all", label: "All statuses" },
                      { value: "open", label: "Open" },
                      { value: "done", label: "Acknowledged" },
                    ]}
                  />
                </div>
              </div>
            </div>
            {visibleAlerts.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={data.alerts.length ? "No matching alerts" : "No alerts yet"}
                  description={
                    data.alerts.length
                      ? "Try another severity or status."
                      : "Alerts appear here when a topic matches a rule."
                  }
                  action={
                    data.alerts.length ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSeverityFilter("all");
                          setAckState("all");
                        }}
                      >
                        Clear filters
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {visibleAlerts.map((alert) => {
                  const Icon = alert.acknowledged
                    ? Check
                    : { critical: OctagonAlert, warning: AlertTriangle, info: Info }[alert.severity];
                  const tone = alert.acknowledged
                    ? "bg-raised text-ink-muted"
                    : {
                        critical: "bg-danger/10 text-danger",
                        warning: "bg-warning/10 text-warning",
                        info: "bg-info/10 text-info",
                      }[alert.severity];
                  return (
                    <li
                      key={alert.id}
                      className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-2 px-4 py-4 transition-colors hover:bg-surface-hover sm:grid-cols-[auto_1fr_auto] sm:px-5"
                    >
                      <span className={`mt-0.5 grid size-8 place-items-center rounded-full ${tone}`}>
                        <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <div className="space-y-1 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <Link
                            className="text-sm font-medium text-ink hover:text-signal hover:underline"
                            href={`/trends/${alert.topicId}`}
                          >
                            {alert.topicName}
                          </Link>
                          <SeverityIndicator severity={alert.severity} />
                        </div>
                        <p className="text-[13px] leading-relaxed text-ink-secondary">
                          {alert.message.replaceAll("+-", "−")}
                        </p>
                        <p className="flex flex-wrap gap-x-2 gap-y-1 pt-1 text-xs text-ink-muted">
                          <span className="max-sm:w-full">{alert.ruleName}</span>
                          <span className="hidden sm:inline" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums">
                            {formatDateTimeUtc(alert.triggeredAt)} · {alert.originSummary}
                          </span>
                        </p>
                      </div>
                      <div className="col-start-2 self-center sm:col-start-3">
                        <Button
                          variant={alert.acknowledged ? "ghost" : "secondary"}
                          size="sm"
                          disabled={saving}
                          aria-label={`${alert.acknowledged ? "Reopen" : "Acknowledge"} ${alert.ruleName} for ${alert.topicName}`}
                          onClick={() =>
                            void update(
                              String(alert.id),
                              "PATCH",
                              { acknowledged: !alert.acknowledged },
                              alert.acknowledged ? "Alert reopened." : "Alert acknowledged.",
                            )
                          }
                        >
                          {alert.acknowledged ? (
                            <>
                              <Undo2 size={14} aria-hidden="true" /> Reopen
                            </>
                          ) : (
                            <>
                              <Check size={14} aria-hidden="true" /> Acknowledge
                            </>
                          )}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {data.alerts.length >= 100 && (
              <p className="p-4 text-xs text-ink-muted">Filters apply to the latest 100 alerts.</p>
            )}
          </section>

          <section id="rules" className="panel scroll-mt-20">
            <div className="flex items-center justify-between border-b border-line p-4 sm:px-5">
              <h2 className="panel-title">Monitoring rules</h2>
              <span className="text-xs text-ink-muted">Toggle to pause</span>
            </div>
            {data.rules.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No monitoring rules"
                  description="Add a rule to watch a keyword, score or growth threshold."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setBanner(null);
                        setDialogOpen(true);
                      }}
                    >
                      Create first rule
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {data.rules.map((rule) => (
                  <li key={rule.id} className="p-4 sm:px-5">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-sm font-medium [overflow-wrap:anywhere] ${rule.enabled ? "text-ink" : "text-ink-muted line-through"}`}
                      >
                        {rule.name}
                      </span>
                      <Switch
                        checked={rule.enabled}
                        disabled={saving}
                        aria-label={`Toggle rule ${rule.name}`}
                        onCheckedChange={(enabled) =>
                          void update(
                            `rules/${rule.id}`,
                            "PATCH",
                            { enabled },
                            enabled ? "Rule enabled." : "Rule paused.",
                          )
                        }
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary tabular-nums [overflow-wrap:anywhere]">
                      {ruleSummary(rule)}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <SeverityIndicator severity={rule.severity} />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setBanner(null);
                          setPendingDelete(rule);
                        }}
                        aria-label={`Delete rule ${rule.name}`}
                        title="Delete rule"
                        className="grid size-8 place-items-center rounded-md text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 size={15} strokeWidth={1.7} aria-hidden="true" />
                      </button>
                    </div>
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
