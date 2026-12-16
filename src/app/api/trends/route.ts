import { NextRequest, NextResponse } from "next/server";
import { getAllTopics, getOriginCounts } from "@/lib/db/repository";
import { rangeToDays } from "@/lib/format";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getReadyDb();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const lifecycle = searchParams.get("lifecycle") || "all";
    const platform = searchParams.get("platform") || "all";
    const origin = searchParams.get("origin") || "all";
    const sort = searchParams.get("sort") || "score";
    const dir = searchParams.get("dir") === "asc" ? "asc" : "desc";
    const range = searchParams.get("range") || "30d";
    const spanDays = rangeToDays(range);

    let topics = getAllTopics(db);

    if (q) {
      topics = topics.filter((t) => {
        const hay = [
          t.name,
          t.category,
          t.lifecycle,
          ...t.keywords.map((k) => k.term),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
    }

    if (lifecycle !== "all") {
      topics = topics.filter(
        (t) => t.lifecycle.toLowerCase() === lifecycle.toLowerCase(),
      );
    }

    if (platform !== "all") {
      topics = topics.filter((t) =>
        t.platforms.some((p) => p.platform.toLowerCase() === platform.toLowerCase()),
      );
    }

    if (origin !== "all") {
      topics = topics.filter(
        (t) =>
          (origin === "live" && t.origins.live > 0) ||
          (origin === "imported" && t.origins.imported > 0) ||
          (origin === "simulated" && t.origins.simulated > 0),
      );
    }

    const factor = dir === "asc" ? 1 : -1;
    topics.sort((a, b) => {
      let diff = 0;
      switch (sort) {
        case "growth":
          diff = a.growthVelocity - b.growthVelocity;
          break;
        case "acceleration":
          diff = a.growthAcceleration - b.growthAcceleration;
          break;
        case "engagement":
          diff = a.engagementVelocity - b.engagementVelocity;
          break;
        case "confidence":
          diff = a.confidence - b.confidence;
          break;
        case "mentions":
          diff = a.mentionCount - b.mentionCount;
          break;
        case "novelty":
          diff = a.topicNovelty - b.topicNovelty;
          break;
        case "score":
        default:
          diff = a.trendScore - b.trendScore;
          break;
      }
      return diff * factor || b.confidence - a.confidence || a.id.localeCompare(b.id);
    });

    const sliced = topics.map((t) => ({
      ...t,
      timeseries: t.timeseries.slice(-spanDays),
    }));

    return NextResponse.json({
      items: sliced,
      total: sliced.length,
      origins: getOriginCounts(db),
      range,
      sort,
      dir,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load trends" },
      { status: 500 },
    );
  }
}
