"use client";

import { Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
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
}> = [
  { key: "growthVelocity", label: "Growth velocity", hint: "Recent vs smoothed baseline daily rate" },
  { key: "growthAcceleration", label: "Growth acceleration", hint: "Shift between latest and prior sub-window" },
  { key: "engagementVelocity", label: "Engagement velocity", hint: "Winsorized daily engagement rate change" },
  { key: "novelty", label: "Topic novelty", hint: "Share of lifetime mentions inside recent window" },
  { key: "crossPlatform", label: "Cross-platform presence", hint: "Active platform count weighted by balance" },
  { key: "volumeSupport", label: "Volume support", hint: "Diminishing-returns support against tiny noise" },
];

export default function SettingsPage() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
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

  const loadSettings = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      hydrate(json as SettingsResponse);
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
    const handler = () => void loadSettings();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadSettings]);

  const weightSum = Object.values(weightsPct).reduce(
    (acc, v) => acc + (Number(v) || 0),
    0,
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const subs = redditSubreddits
        .split(",")
        .map((s) => s.trim().replace(/^r\//i, ""))
        .filter(Boolean);
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scoringWeights: weightsPct,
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
      setStatusMsg(
        `Saved to SQLite. Weights normalized to 100% and all trends recalculated (${json.newAlertsCount ?? 0} new alert(s)).`,
      );
      notifyDataChanged();
    } catch (err) {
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

  const handleDemoAction = async (
    endpoint: "/api/demo/replay" | "/api/demo/reset",
  ) => {
    setDemoBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg(json.error || "Demo action failed.");
        return;
      }
      if (endpoint === "/api/demo/reset") {
        setStatusMsg(
          `Demo dataset reset to Step 0 (${json.inserted} simulated records).`,
        );
      } else if (json.exhausted) {
        setStatusMsg(json.message);
      } else {
        setStatusMsg(
          `Applied replay batch ${json.step}/${json.maxSteps}: ${json.recordsInserted} inserted, ${json.recordsDeduplicated} deduplicated, ${json.newAlertsCount} new alert(s).`,
        );
      }
      await loadSettings();
      notifyDataChanged();
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="pb-4">
        <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
          Settings
        </h1>
        <p className="mt-1 text-xs text-ink-muted">
          Scoring weights, observation windows, synthesis mode, and collector defaults persist in SQLite and recalculate rankings on save
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadSettings} />}

      {loading && !data ? (
        <LoadingRows rows={8} label="Loading settings" />
      ) : data ? (
        <form onSubmit={handleSave} className="divide-y divide-line border-t border-line">
          {/* 1. Scoring weights */}
          <section className="grid grid-cols-1 gap-6 py-7 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <h2 className="text-sm font-medium text-ink">Trend scoring weights</h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Adjust how heavily each normalized factor contributes to the 0–100 score. Values are normalized to 100% automatically when saved.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <span
                  className={`font-mono text-xs tabular-nums ${
                    weightSum === 100 ? "text-ink-secondary" : "text-warning"
                  }`}
                >
                  Total: {weightSum}%
                </span>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="text-xs font-medium text-signal hover:underline"
                >
                  Reset defaults
                </button>
              </div>
            </div>

            <div className="max-w-xl space-y-5 lg:col-span-8">
              {WEIGHT_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Slider
                    label={field.label}
                    min={0}
                    max={60}
                    step={1}
                    value={weightsPct[field.key]}
                    format={(v) => `${v}%`}
                    onValueChange={(next) =>
                      setWeightsPct((prev) => ({
                        ...prev,
                        [field.key]: typeof next === "number" ? next : next[0],
                      }))
                    }
                  />
                  <p className="text-[11px] text-ink-muted">{field.hint}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Observation windows */}
          <section className="grid grid-cols-1 gap-6 py-7 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-4">
              <h2 className="text-sm font-medium text-ink">Observation windows</h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Anchored to the most recent timestamp in the dataset so velocity and acceleration remain reproducible.
              </p>
            </div>
            <div className="grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-8">
              <div>
                <label
                  htmlFor="win-recent"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Recent window (days)
                </label>
                <input
                  id="win-recent"
                  type="number"
                  min={3}
                  max={21}
                  value={recentDays}
                  onChange={(e) => setRecentDays(Number(e.target.value))}
                  className="tr-input font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="win-baseline"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Baseline window (days)
                </label>
                <input
                  id="win-baseline"
                  type="number"
                  min={7}
                  max={90}
                  value={baselineDays}
                  onChange={(e) => setBaselineDays(Number(e.target.value))}
                  className="tr-input font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="win-sub"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Sub-window (days)
                </label>
                <input
                  id="win-sub"
                  type="number"
                  min={2}
                  max={Math.max(2, recentDays - 1)}
                  value={subWindowDays}
                  onChange={(e) => setSubWindowDays(Number(e.target.value))}
                  className="tr-input font-mono tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* 3. AI provider & environment credentials */}
          <section className="grid grid-cols-1 gap-6 py-7 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <h2 className="text-sm font-medium text-ink">AI analysis provider</h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Select how research briefs are synthesized. When a selected key is missing or fails, TrendRadar falls back to deterministic rule-based mode.
              </p>
              <div className="pt-1">
                <ProviderIndicator
                  provider={data.aiStatus.activeProvider}
                  model={data.aiStatus.activeModel}
                />
              </div>
            </div>
            <div className="max-w-xl space-y-5 lg:col-span-8">
              <div className="max-w-sm">
                <Select
                  label="Preferred synthesis mode"
                  value={aiProvider}
                  onValueChange={(v) => setAiProvider(v as AIProviderMode)}
                  options={[
                    { value: "auto", label: "Auto (Gemini → OpenAI → Rule-based)" },
                    { value: "rule-based", label: "Rule-based only (deterministic)" },
                    { value: "gemini", label: "Gemini API (GEMINI_API_KEY)" },
                    { value: "openai", label: "OpenAI API (OPENAI_API_KEY)" },
                  ]}
                />
              </div>

              <div>
                <h3 className="mb-2 text-xs font-medium text-ink-secondary">
                  Environment variables (read-only)
                </h3>
                <dl className="divide-y divide-line-subtle border-y border-line-subtle text-xs">
                  {(
                    [
                      ["YOUTUBE_API_KEY", data.credentials.youtubeApiKey],
                      ["REDDIT_CLIENT_ID", data.credentials.redditClientId],
                      ["REDDIT_CLIENT_SECRET", data.credentials.redditClientSecret],
                      ["GEMINI_API_KEY", data.credentials.geminiApiKey],
                      ["OPENAI_API_KEY", data.credentials.openaiApiKey],
                    ] as const
                  ).map(([envName, isSet]) => (
                    <div key={envName} className="flex items-center justify-between py-2">
                      <dt className="font-mono text-[11px] text-ink-secondary">
                        {envName}
                      </dt>
                      <dd
                        className={`text-xs ${
                          isSet ? "text-origin-live" : "text-ink-muted"
                        }`}
                      >
                        {isSet ? "Configured" : "Not set"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </section>

          {/* 4. Live collector queries */}
          <section className="grid grid-cols-1 gap-6 py-7 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-4">
              <h2 className="text-sm font-medium text-ink">Live adapter queries</h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Default search queries used by the YouTube Data API v3 and Reddit OAuth2 adapters during manual synchronization.
              </p>
            </div>
            <div className="max-w-xl space-y-4 lg:col-span-8">
              <div>
                <label
                  htmlFor="yt-query"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  YouTube search query
                </label>
                <input
                  id="yt-query"
                  value={youtubeQuery}
                  onChange={(e) => setYoutubeQuery(e.target.value)}
                  className="tr-input"
                />
              </div>
              <div>
                <label
                  htmlFor="reddit-subs"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Reddit subreddits (comma-separated, max 6)
                </label>
                <input
                  id="reddit-subs"
                  value={redditSubreddits}
                  onChange={(e) => setRedditSubreddits(e.target.value)}
                  className="tr-input"
                />
              </div>
              <div>
                <label
                  htmlFor="reddit-query"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Reddit keyword filter (optional)
                </label>
                <input
                  id="reddit-query"
                  value={redditQuery}
                  onChange={(e) => setRedditQuery(e.target.value)}
                  className="tr-input"
                />
              </div>
            </div>
          </section>

          {/* 5. Demo replay controls */}
          <section className="grid grid-cols-1 gap-6 py-7 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-4">
              <h2 className="text-sm font-medium text-ink">Simulated demo dataset</h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Advance sequentially through 3 deterministic daily batches or reset simulated rows back to Step 0. Imported CSV rows and alert rules are kept.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 lg:col-span-8">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={demoBusy}
                disabled={
                  data.settings.replayState.currentStep >=
                  data.settings.replayState.maxSteps
                }
                onClick={() => void handleDemoAction("/api/demo/replay")}
              >
                <Play className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                Advance replay ({data.settings.replayState.currentStep}/
                {data.settings.replayState.maxSteps})
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={demoBusy}
                onClick={() => void handleDemoAction("/api/demo/reset")}
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                Reset demo dataset
              </Button>
            </div>
          </section>

          {/* Footer save bar */}
          <div className="flex flex-wrap items-center gap-4 pt-6">
            <Button type="submit" variant="primary" size="md" loading={saving}>
              Save configuration
            </Button>
            {statusMsg && (
              <p role="status" className="text-xs text-ink-secondary">
                {statusMsg}
              </p>
            )}
          </div>
        </form>
      ) : null}
    </div>
  );
}
