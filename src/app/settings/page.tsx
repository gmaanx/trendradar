"use client";

import { Play, RotateCcw, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { ProviderBadge } from "@/components/Badges";
import { ErrorBanner, LoadingPanel } from "@/components/States";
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

const WEIGHT_LABELS: Array<{ key: keyof ScoringWeights; label: string; hint: string }> = [
  { key: "growthVelocity", label: "Growth Velocity", hint: "Recent vs smoothed baseline daily rate" },
  { key: "growthAcceleration", label: "Growth Acceleration", hint: "Change between latest and prior sub-window" },
  { key: "engagementVelocity", label: "Engagement Velocity", hint: "Winsorized daily engagement shift" },
  { key: "novelty", label: "Topic Novelty", hint: "Share of lifetime mentions inside recent window" },
  { key: "crossPlatform", label: "Cross-Platform Presence", hint: "Active platform count weighted by balance" },
  { key: "volumeSupport", label: "Volume Support", hint: "Diminishing-returns support against tiny noise" },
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
    document.title = "Settings | TrendRadar";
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

  const weightSum = Object.values(weightsPct).reduce((acc, v) => acc + (Number(v) || 0), 0);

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
        `Settings persisted to SQLite. Weights auto-normalized to 100% and all trend scores recalculated (${json.newAlertsCount ?? 0} new alert(s)).`,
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

  const handleDemoAction = async (endpoint: "/api/demo/replay" | "/api/demo/reset") => {
    setDemoBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg(json.error || "Demo operation failed.");
        return;
      }
      if (endpoint === "/api/demo/reset") {
        setStatusMsg(`Demo dataset reset to Step 0 (${json.inserted} simulated records seeded).`);
      } else if (json.exhausted) {
        setStatusMsg(json.message);
      } else {
        setStatusMsg(
          `Applied replay batch ${json.step}/${json.maxSteps}: inserted ${json.recordsInserted}, deduplicated ${json.recordsDeduplicated}, triggered ${json.newAlertsCount} new alert(s).`,
        );
      }
      await loadSettings();
      notifyDataChanged();
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
          Settings &amp; Model Configuration
        </h1>
        <p className="mt-0.5 text-xs text-zinc-500">
          All scoring parameters, observation windows, and collector queries persist in SQLite across refreshes and immediately re-score trends
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadSettings} />}

      {loading && !data ? (
        <LoadingPanel rows={6} />
      ) : data ? (
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Scoring weights */}
            <section className="space-y-4 rounded-md border border-line bg-surface p-4 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-zinc-100">
                    Trend Scoring Weights
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Automatically normalized to 100% upon save
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                      weightSum === 100
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                    }`}
                  >
                    Sum: {weightSum}%
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="rounded border border-line-strong bg-shell px-2 py-1 text-[11px] text-zinc-300 hover:bg-surface-hover"
                  >
                    Reset defaults
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {WEIGHT_LABELS.map((item) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor={`weight-${item.key}`} className="font-medium text-zinc-200">
                        {item.label}
                        <span className="ml-2 font-normal text-[11px] text-zinc-500">
                          {item.hint}
                        </span>
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${item.label} numeric percentage`}
                        value={weightsPct[item.key]}
                        onChange={(e) =>
                          setWeightsPct((prev) => ({
                            ...prev,
                            [item.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-16 rounded border border-line-strong bg-shell px-2 py-0.5 text-right font-mono text-xs text-zinc-100"
                      />
                    </div>
                    <input
                      id={`weight-${item.key}`}
                      type="range"
                      min={0}
                      max={60}
                      value={weightsPct[item.key]}
                      onChange={(e) =>
                        setWeightsPct((prev) => ({
                          ...prev,
                          [item.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full cursor-pointer accent-emerald-500"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="win-recent" className="mb-1 block text-xs text-zinc-400">
                    Recent window (days)
                  </label>
                  <input
                    id="win-recent"
                    type="number"
                    min={3}
                    max={21}
                    value={recentDays}
                    onChange={(e) => setRecentDays(Number(e.target.value))}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="win-baseline" className="mb-1 block text-xs text-zinc-400">
                    Baseline window (days)
                  </label>
                  <input
                    id="win-baseline"
                    type="number"
                    min={7}
                    max={90}
                    value={baselineDays}
                    onChange={(e) => setBaselineDays(Number(e.target.value))}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="win-sub" className="mb-1 block text-xs text-zinc-400">
                    Accel. sub-window (days)
                  </label>
                  <input
                    id="win-sub"
                    type="number"
                    min={2}
                    max={Math.max(2, recentDays - 1)}
                    value={subWindowDays}
                    onChange={(e) => setSubWindowDays(Number(e.target.value))}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                  />
                </div>
              </div>
            </section>

            {/* AI + credentials + queries */}
            <div className="space-y-4 xl:col-span-5">
              <section className="space-y-3 rounded-md border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-zinc-100">
                    AI Analysis Provider
                  </h2>
                  <ProviderBadge
                    provider={data.aiStatus.activeProvider}
                    model={data.aiStatus.activeModel}
                  />
                </div>
                <div>
                  <label htmlFor="ai-provider-select" className="mb-1 block text-xs text-zinc-400">
                    Preferred mode
                  </label>
                  <select
                    id="ai-provider-select"
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as AIProviderMode)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    <option value="auto">Auto (Gemini → OpenAI → Rule-Based)</option>
                    <option value="rule-based">Rule-Based Only (Deterministic)</option>
                    <option value="gemini">Gemini API (requires GEMINI_API_KEY)</option>
                    <option value="openai">OpenAI API (requires OPENAI_API_KEY)</option>
                  </select>
                </div>

                <div className="border-t border-line pt-3">
                  <h3 className="mb-2 text-xs font-medium text-zinc-300">
                    Environment Credentials (read-only)
                  </h3>
                  <ul className="space-y-1.5 font-mono text-[11px]">
                    {(
                      [
                        ["YOUTUBE_API_KEY", data.credentials.youtubeApiKey],
                        ["REDDIT_CLIENT_ID", data.credentials.redditClientId],
                        ["REDDIT_CLIENT_SECRET", data.credentials.redditClientSecret],
                        ["GEMINI_API_KEY", data.credentials.geminiApiKey],
                        ["OPENAI_API_KEY", data.credentials.openaiApiKey],
                      ] as const
                    ).map(([envName, isSet]) => (
                      <li key={envName} className="flex items-center justify-between">
                        <span className="text-zinc-400">{envName}</span>
                        <span
                          className={
                            isSet ? "text-emerald-400" : "text-zinc-500"
                          }
                        >
                          {isSet ? "Configured" : "Not set"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="space-y-3 rounded-md border border-line bg-surface p-4">
                <h2 className="text-sm font-medium text-zinc-100">
                  Live Adapter Queries
                </h2>
                <div>
                  <label htmlFor="yt-query" className="mb-1 block text-xs text-zinc-400">
                    YouTube search query
                  </label>
                  <input
                    id="yt-query"
                    value={youtubeQuery}
                    onChange={(e) => setYoutubeQuery(e.target.value)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="reddit-subs" className="mb-1 block text-xs text-zinc-400">
                    Reddit subreddits (comma-separated, max 6)
                  </label>
                  <input
                    id="reddit-subs"
                    value={redditSubreddits}
                    onChange={(e) => setRedditSubreddits(e.target.value)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="reddit-query" className="mb-1 block text-xs text-zinc-400">
                    Reddit keyword filter (optional)
                  </label>
                  <input
                    id="reddit-query"
                    value={redditQuery}
                    onChange={(e) => setRedditQuery(e.target.value)}
                    className="w-full rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </section>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Saving & Recalculating..." : "Save Configuration"}
              </button>
              {statusMsg && (
                <span role="status" className="text-xs text-zinc-300">
                  {statusMsg}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-zinc-500">
                Replay {data.settings.replayState.currentStep}/
                {data.settings.replayState.maxSteps}
              </span>
              <button
                type="button"
                disabled={
                  demoBusy ||
                  data.settings.replayState.currentStep >=
                    data.settings.replayState.maxSteps
                }
                onClick={() => handleDemoAction("/api/demo/replay")}
                className="inline-flex items-center gap-1.5 rounded border border-line-strong bg-shell px-3 py-1.5 text-xs text-zinc-200 hover:bg-surface-hover disabled:opacity-40"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                Advance Replay
              </button>
              <button
                type="button"
                disabled={demoBusy}
                onClick={() => handleDemoAction("/api/demo/reset")}
                className="inline-flex items-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset Demo Dataset
              </button>
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}
