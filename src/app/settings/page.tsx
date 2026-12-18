"use client";

import { Play, RotateCcw, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/arc/dialog/dialog";
import { Select } from "@/components/arc/select/select";
import { Slider } from "@/components/arc/slider/slider";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { ProviderIndicator } from "@/components/Indicators";
import { ErrorBanner, LoadingRows } from "@/components/States";
import {
  type AIProviderMode,
  type AppSettings,
  DEFAULT_SCORING_WEIGHTS,
  DEFAULT_WINDOW_CONFIG,
  normalizeWeights,
  type ResolvedAIProvider,
  type ScoringWeights,
} from "@/lib/types";

interface SettingsResponse {
  settings: AppSettings;
  aiStatus: {
    activeProvider: ResolvedAIProvider;
    activeModel: string;
    geminiConfigured: boolean;
    openaiConfigured: boolean;
  };
  credentials: {
    youtubeApiKey: boolean;
    redditClientId: boolean;
    redditClientSecret: boolean;
    geminiApiKey: boolean;
    openaiApiKey: boolean;
  };
}

const WEIGHT_FIELDS: Array<{
  key: keyof ScoringWeights;
  label: string;
  hint: string;
  tone: string;
}> = [
  {
    key: "growthVelocity",
    label: "Growth velocity",
    hint: "Daily activity against the smoothed baseline",
    tone: "bg-signal",
  },
  {
    key: "growthAcceleration",
    label: "Growth acceleration",
    hint: "How quickly the growth rate changes",
    tone: "bg-info",
  },
  {
    key: "engagementVelocity",
    label: "Engagement velocity",
    hint: "Daily engagement after capping outliers",
    tone: "bg-[#ecac73]",
  },
  {
    key: "novelty",
    label: "Topic novelty",
    hint: "Recent activity and the age of the topic",
    tone: "bg-[#c5a8f7]",
  },
  {
    key: "crossPlatform",
    label: "Cross-platform presence",
    hint: "How evenly activity spans platforms",
    tone: "bg-[#f08d9b]",
  },
  {
    key: "volumeSupport",
    label: "Volume support",
    hint: "Support from larger recent samples",
    tone: "bg-[#7fc8e9]",
  },
];

export default function SettingsPage() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [weightsEdited, setWeightsEdited] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const [weightsPct, setWeightsPct] = useState<ScoringWeights>({
    growthVelocity: 28,
    growthAcceleration: 22,
    engagementVelocity: 16,
    novelty: 14,
    crossPlatform: 10,
    volumeSupport: 10,
  });
  const [recentDays, setRecentDays] = useState(7);
  const [baselineDays, setBaselineDays] = useState(23);
  const [subWindowDays, setSubWindowDays] = useState(3);
  const [aiProvider, setAiProvider] = useState<AIProviderMode>("auto");
  const [youtubeQuery, setYoutubeQuery] = useState("");
  const [redditSubreddits, setRedditSubreddits] = useState("");
  const [redditQuery, setRedditQuery] = useState("");

  useEffect(() => {
    document.title = "Settings · TrendRadar";
  }, []);

  const hydrate = (resp: SettingsResponse) => {
    setData(resp);
    setDirty(false);
    setWeightsEdited(false);
    const w = resp.settings.scoringWeights;
    setWeightsPct({
      growthVelocity: Math.round(w.growthVelocity * 100),
      growthAcceleration: Math.round(w.growthAcceleration * 100),
      engagementVelocity: Math.round(w.engagementVelocity * 100),
      novelty: Math.round(w.novelty * 100),
      crossPlatform: Math.round(w.crossPlatform * 100),
      volumeSupport: Math.round(w.volumeSupport * 100),
    });
    setRecentDays(resp.settings.windows.recentDays);
    setBaselineDays(resp.settings.windows.baselineDays);
    setSubWindowDays(resp.settings.windows.subWindowDays);
    setAiProvider(resp.settings.aiProvider);
    setYoutubeQuery(resp.settings.sourceQueries.youtubeQuery);
    setRedditSubreddits(resp.settings.sourceQueries.redditSubreddits.join(", "));
    setRedditQuery(resp.settings.sourceQueries.redditQuery);
  };

  const loadSettings = useCallback(async (keepDraft = false) => {
    setError(null);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      if (keepDraft) setData(json as SettingsResponse);
      else hydrate(json as SettingsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  useEffect(() => {
    const handler = () => void loadSettings(dirty);
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadSettings, dirty]);

  const weightSum = Object.values(weightsPct).reduce((acc, v) => acc + (Number(v) || 0), 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFailed(false);
    setStatusMsg(null);
    try {
      const subs = redditSubreddits
        .split(",")
        .map((s) => s.trim().replace(/^r\//i, ""))
        .filter(Boolean);
      if (subs.length > 6 || subs.some((s) => s.length > 40)) {
        throw new Error("Enter up to six subreddits with at most 40 characters each.");
      }
      if (!youtubeQuery.trim()) throw new Error("Enter a YouTube search query.");
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scoringWeights: weightsEdited ? weightsPct : undefined,
          windows: { recentDays, baselineDays, subWindowDays },
          aiProvider,
          sourceQueries: {
            youtubeQuery,
            youtubeMaxResults: data?.settings.sourceQueries.youtubeMaxResults ?? 15,
            redditSubreddits: subs.length > 0 ? subs : ["technology"],
            redditQuery,
            redditLimit: data?.settings.sourceQueries.redditLimit ?? 20,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      hydrate(json as SettingsResponse);
      setStatusMsg(`Saved and recalculated rankings. ${json.newAlertsCount ?? 0} new alerts.`);
      notifyDataChanged();
    } catch (err) {
      setFailed(true);
      setStatusMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setWeightsPct({
      growthVelocity: Math.round(DEFAULT_SCORING_WEIGHTS.growthVelocity * 100),
      growthAcceleration: Math.round(DEFAULT_SCORING_WEIGHTS.growthAcceleration * 100),
      engagementVelocity: Math.round(DEFAULT_SCORING_WEIGHTS.engagementVelocity * 100),
      novelty: Math.round(DEFAULT_SCORING_WEIGHTS.novelty * 100),
      crossPlatform: Math.round(DEFAULT_SCORING_WEIGHTS.crossPlatform * 100),
      volumeSupport: Math.round(DEFAULT_SCORING_WEIGHTS.volumeSupport * 100),
    });
    setRecentDays(DEFAULT_WINDOW_CONFIG.recentDays);
    setBaselineDays(DEFAULT_WINDOW_CONFIG.baselineDays);
    setSubWindowDays(DEFAULT_WINDOW_CONFIG.subWindowDays);
  };

  const handleDemoAction = async (endpoint: "/api/demo/replay" | "/api/demo/reset") => {
    setResetOpen(false);
    setDemoBusy(true);
    setFailed(false);
    setStatusMsg(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setFailed(true);
        setStatusMsg(json.error || "Demo action failed.");
        return;
      }
      if (endpoint === "/api/demo/reset") {
        setStatusMsg(`Demo dataset reset to Step 0 (${json.inserted} simulated records).`);
      } else if (json.exhausted) {
        setStatusMsg(json.message);
      } else {
        setStatusMsg(
          `Applied replay batch ${json.step}/${json.maxSteps} · ${json.recordsInserted} inserted, ${json.recordsDeduplicated} deduplicated, ${json.newAlertsCount} new alerts.`,
        );
      }
      notifyDataChanged();
    } catch (err) {
      setFailed(true);
      setStatusMsg(err instanceof Error ? err.message : "Demo update failed. Try again.");
    } finally {
      setDemoBusy(false);
    }
  };

  const normalized = normalizeWeights(weightsPct);
  const markDirty = () => {
    setStatusMsg(null);
    setDirty(true);
  };
  const busy = saving || demoBusy;
  const feedback = statusMsg && (
    <p role={failed ? "alert" : "status"} className={`text-[13px] ${failed ? "text-danger" : "text-signal"}`}>
      {statusMsg}
    </p>
  );

  return (
    <div className="space-y-5">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Configure scoring, analysis and data collection for this workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {dirty && <span className="text-xs text-warning">Unsaved changes</span>}
          <Button
            form="configuration"
            type="submit"
            variant="primary"
            size="md"
            loading={saving}
            disabled={busy || !data}
          >
            <Save size={15} aria-hidden="true" /> Save configuration
          </Button>
        </div>
      </div>

      {feedback}
      {error && <ErrorBanner message={error} onRetry={() => void loadSettings(dirty)} />}

      {loading && !data ? (
        <LoadingRows rows={8} label="Loading settings" />
      ) : data ? (
        <form id="configuration" onSubmit={handleSave} className="space-y-5" onChange={markDirty}>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(350px,1fr)]">
            <div className="min-w-0 space-y-5">
              <section className="panel p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="panel-title">Scoring weights</h2>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      handleResetDefaults();
                      setWeightsEdited(true);
                      setFailed(false);
                      setDirty(true);
                      setStatusMsg("Default weights and windows restored. Save to apply.");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-signal"
                  >
                    <RotateCcw size={14} aria-hidden="true" /> Reset defaults
                  </button>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  The six factors below contribute to each score before confidence and spike adjustments.
                </p>
                <div className="mt-6 flex items-center justify-between gap-3 text-xs text-ink-secondary">
                  <span>Relative contribution</span>
                  <span className={`tabular-nums ${weightSum === 100 ? "text-ink" : "text-warning"}`}>
                    Total {weightSum}%
                  </span>
                </div>
                <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
                  {WEIGHT_FIELDS.map(({ key, tone }) => (
                    <span key={key} className={tone} style={{ flexGrow: normalized[key] }} />
                  ))}
                </div>
                {weightSum !== 100 && (
                  <p className="mt-2 text-xs text-warning" role="status">
                    {weightSum
                      ? "Weights will scale to 100% when saved."
                      : "All weights are zero. Saving will restore the default weights."}
                  </p>
                )}
                <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  {WEIGHT_FIELDS.map(({ key, label, tone, hint }) => (
                    <div key={key} className="relative min-w-0">
                      <span
                        className={`absolute left-0 top-1.5 size-2 rounded-sm ${tone}`}
                        aria-hidden="true"
                      />
                      <div className="[&>div]:[--slider-thumb:15px]! [&>div]:[--slider-track:4px]! [&>div>div:first-child]:pl-4">
                        <Slider
                          label={label}
                          min={0}
                          max={100}
                          step={1}
                          disabled={busy}
                          value={weightsPct[key]}
                          format={(v) => `${v}%`}
                          onValueChange={(next) => {
                            markDirty();
                            setWeightsEdited(true);
                            setWeightsPct((prev) => ({
                              ...prev,
                              [key]: typeof next === "number" ? next : next[0],
                            }));
                          }}
                        />
                      </div>
                      <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel p-4 sm:p-6">
                <h2 className="panel-title">Observation windows</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  Compare recent activity with the prior baseline. Windows end at the latest publication time
                  in your data.
                </p>
                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      ["win-recent", "Recent", recentDays, setRecentDays, 3, 21],
                      ["win-baseline", "Baseline", baselineDays, setBaselineDays, 7, 90],
                      [
                        "win-sub",
                        "Acceleration",
                        subWindowDays,
                        setSubWindowDays,
                        2,
                        Math.min(10, Math.max(2, recentDays - 1)),
                      ],
                    ] as const
                  ).map(([id, label, value, set, min, max]) => (
                    <div key={id}>
                      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-secondary">
                        {label} (days)
                      </label>
                      <input
                        id={id}
                        type="number"
                        required
                        min={min}
                        max={max}
                        disabled={busy}
                        value={value || ""}
                        onChange={(e) => set(Number(e.target.value))}
                        className="tr-input tabular-nums"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs leading-relaxed text-ink-muted">
                  Acceleration compares the latest {subWindowDays} days with the preceding {subWindowDays}.
                </p>
              </section>

              <section id="demo" className="panel scroll-mt-20 p-4 sm:p-6">
                <h2 className="panel-title">Demo replay</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  Advance the simulated dataset one day at a time. Each step recalculates scores and checks
                  alert rules.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={demoBusy}
                    disabled={
                      busy || data.settings.replayState.currentStep >= data.settings.replayState.maxSteps
                    }
                    onClick={() => void handleDemoAction("/api/demo/replay")}
                  >
                    <Play size={14} aria-hidden="true" /> Advance replay (
                    {data.settings.replayState.currentStep}/{data.settings.replayState.maxSteps})
                  </Button>
                  <Dialog open={resetOpen} onOpenChange={setResetOpen}>
                    <DialogTrigger asChild>
                      <Button type="button" variant="ghost" size="sm" disabled={busy}>
                        <RotateCcw size={14} aria-hidden="true" /> Reset demo
                      </Button>
                    </DialogTrigger>
                    <DialogContent
                      title="Reset demo dataset?"
                      description="This restores the original simulated records and clears all alert history and cached briefs. Live and imported records, saved settings and alert rules are kept."
                    >
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setResetOpen(false)}>
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void handleDemoAction("/api/demo/reset")}
                        >
                          Reset demo dataset
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
                {demoBusy && (
                  <p role="status" className="mt-3 text-xs text-ink-muted">
                    Updating simulated records…
                  </p>
                )}
              </section>
            </div>

            <div className="min-w-0 space-y-5">
              <section id="provider" className="panel scroll-mt-20 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="panel-title">AI analysis</h2>
                  <ProviderIndicator
                    provider={data.aiStatus.activeProvider}
                    model={data.aiStatus.activeModel}
                  />
                </div>
                <div className="mt-5">
                  <Select
                    label="Preferred provider"
                    value={aiProvider}
                    disabled={busy}
                    onValueChange={(v) => {
                      markDirty();
                      setAiProvider(v as AIProviderMode);
                    }}
                    options={[
                      { value: "auto", label: "Automatic" },
                      { value: "rule-based", label: "Rule-based only" },
                      { value: "gemini", label: "Gemini" },
                      { value: "openai", label: "OpenAI" },
                    ]}
                  />
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-ink-muted">
                  {aiProvider === "rule-based"
                    ? "Generate briefs locally using scores and source records."
                    : aiProvider === "auto"
                      ? "Automatic mode prefers Gemini, then OpenAI. If no key is set or a request fails, briefs use local rules."
                      : "A missing key or failed request switches the brief to local rules."}
                </p>
                <h3 className="mt-5 border-t border-line pt-5 text-sm font-medium">API credentials</h3>
                <p className="mt-1 text-xs text-ink-muted">Set these variables in your server environment.</p>
                <dl className="mt-3 space-y-2.5 text-xs">
                  {(
                    [
                      ["GEMINI_API_KEY", data.credentials.geminiApiKey],
                      ["OPENAI_API_KEY", data.credentials.openaiApiKey],
                      ["YOUTUBE_API_KEY", data.credentials.youtubeApiKey],
                      ["REDDIT_CLIENT_ID", data.credentials.redditClientId],
                      ["REDDIT_CLIENT_SECRET", data.credentials.redditClientSecret],
                    ] as const
                  ).map(([envName, isSet]) => (
                    <div key={envName} className="flex flex-wrap items-center justify-between gap-x-2">
                      <dt className="font-mono text-ink-secondary">{envName}</dt>
                      <dd className={isSet ? "text-signal" : "text-ink-muted"}>
                        {isSet ? "Configured" : "Not set"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section id="sources" className="panel scroll-mt-20 p-4 sm:p-6">
                <h2 className="panel-title">Collection queries</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  These queries run when you sync live sources in Social monitoring.
                </p>
                <fieldset disabled={busy} className="mt-5 min-w-0 space-y-4">
                  {(
                    [
                      ["yt-query", "YouTube search query", youtubeQuery, setYoutubeQuery],
                      [
                        "reddit-subs",
                        "Subreddits (comma-separated, up to six)",
                        redditSubreddits,
                        setRedditSubreddits,
                      ],
                      ["reddit-query", "Reddit keyword filter (optional)", redditQuery, setRedditQuery],
                    ] as const
                  ).map(([id, label, value, set]) => (
                    <div key={id}>
                      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-secondary">
                        {label}
                      </label>
                      <input
                        id={id}
                        required={id === "yt-query"}
                        maxLength={id === "reddit-subs" ? undefined : 200}
                        value={value}
                        onChange={(e) => set(e.target.value)}
                        className="tr-input"
                      />
                    </div>
                  ))}
                </fieldset>
              </section>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-4">
            {feedback}
            <Button type="submit" variant="primary" size="md" loading={saving} disabled={busy}>
              Save configuration
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
