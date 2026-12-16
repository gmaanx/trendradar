import { NextRequest, NextResponse } from "next/server";
import { getAIEnvironmentStatus, getOrGenerateExecutiveInsight } from "@/lib/ai/service";
import {
  getAlerts,
  getAllPosts,
  getAllTopics,
  getAppSettings,
  getLastSuccessfulSync,
  getOriginCounts,
  getUnacknowledgedAlertCount,
} from "@/lib/db/repository";
import { resolveDatasetAsOf } from "@/lib/engine/scoring";
import { rangeToDays } from "@/lib/format";
import { getAdapterStatuses, getReadyDb } from "@/lib/services/pipeline";
import type { DailyPoint } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getReadyDb();
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "30d";
    const originFilter = searchParams.get("origin") || "all";
    const spanDays = rangeToDays(range);

    const allPosts = getAllPosts(db);
    const filteredPosts =
      originFilter === "all"
        ? allPosts
        : allPosts.filter((p) => p.origin === originFilter);

    const allTopics = getAllTopics(db);
    const topics =
      originFilter === "all"
        ? allTopics
        : allTopics.filter(
            (t) =>
              (originFilter === "live" && t.origins.live > 0) ||
              (originFilter === "imported" && t.origins.imported > 0) ||
              (originFilter === "simulated" && t.origins.simulated > 0),
          );

    const asOfMs = resolveDatasetAsOf(allPosts);
    const endDayMs = Date.UTC(
      new Date(asOfMs).getUTCFullYear(),
      new Date(asOfMs).getUTCMonth(),
      new Date(asOfMs).getUTCDate(),
    );

    const timelineMap = new Map<string, DailyPoint>();
    for (let offset = spanDays - 1; offset >= 0; offset--) {
      const key = new Date(endDayMs - offset * 86_400_000).toISOString().slice(0, 10);
      timelineMap.set(key, {
        date: key,
        mentions: 0,
        engagement: 0,
        live: 0,
        imported: 0,
        simulated: 0,
        byPlatform: {},
      });
    }

    const platformMap = new Map<string, { mentions: number; engagement: number }>();
    let totalInRange = 0;

    for (const post of filteredPosts) {
      const key = post.publishedAt.slice(0, 10);
      const bucket = timelineMap.get(key);
      if (bucket) {
        bucket.mentions += 1;
        bucket.engagement += Math.round(post.engagementScore);
        bucket[post.origin] += 1;
        bucket.byPlatform[post.platform] = (bucket.byPlatform[post.platform] ?? 0) + 1;
        totalInRange += 1;

        const p = platformMap.get(post.platform) ?? { mentions: 0, engagement: 0 };
        p.mentions += 1;
        p.engagement += Math.round(post.engagementScore);
        platformMap.set(post.platform, p);
      }
    }

    const timeline = Array.from(timelineMap.values());
    const platforms = Array.from(platformMap.entries())
      .map(([platform, stat]) => ({
        platform,
        mentions: stat.mentions,
        engagement: stat.engagement,
        sharePct: totalInRange > 0 ? Math.round((stat.mentions / totalInRange) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.mentions - a.mentions);

    const credibleTopics = topics.filter((t) => !t.breakdown.flags.lowSampleSize);
    const avgEngagementGrowth =
      credibleTopics.length > 0
        ? Math.round(
            (credibleTopics.reduce((acc, t) => acc + t.engagementVelocity, 0) /
              credibleTopics.length) *
              10,
          ) / 10
        : 0;

    const adapters = getAdapterStatuses(db);
    const activeSources = adapters.filter((a) => a.supported && a.configured).length;
    const liveConfiguredSources = adapters.filter(
      (a) => a.supported && a.configured && a.origin === "live",
    ).length;

    const origins = getOriginCounts(db);
    const settings = getAppSettings(db);
    const executiveInsight = await getOrGenerateExecutiveInsight(db, false);
    const recentAlerts = getAlerts(db, 6);
    const unacknowledgedAlerts = getUnacknowledgedAlertCount(db);
    const lastSync = getLastSuccessfulSync(db);

    return NextResponse.json({
      range,
      originFilter,
      asOf: new Date(asOfMs).toISOString(),
      kpis: {
        totalMentions: filteredPosts.length,
        mentionsInRange: totalInRange,
        emergingCount: topics.filter(
          (t) => t.lifecycle === "Emerging" && !t.breakdown.flags.lowSampleSize,
        ).length,
        acceleratingCount: topics.filter((t) => t.lifecycle === "Accelerating").length,
        lowSampleCount: topics.filter((t) => t.breakdown.flags.lowSampleSize).length,
        avgEngagementGrowth,
        activeSources,
        liveConfiguredSources,
        totalSupportedSources: adapters.filter((a) => a.supported).length,
      },
      origins,
      timeline,
      platforms,
      leaderboard: topics,
      recentAlerts,
      unacknowledgedAlerts,
      executiveInsight,
      lastSync,
      replayState: settings.replayState,
      aiStatus: getAIEnvironmentStatus(settings.aiProvider),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load overview" },
      { status: 500 },
    );
  }
}
