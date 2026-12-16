import { NextRequest, NextResponse } from "next/server";
import {
  getAIEnvironmentStatus,
  getOrGenerateExecutiveInsight,
  getOrGenerateTopicInsight,
} from "@/lib/ai/service";
import { getAllTopics, getAppSettings } from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getReadyDb();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") === "topic" ? "topic" : "executive";
    const topicId = searchParams.get("topicId") || "";
    const settings = getAppSettings(db);
    const aiStatus = getAIEnvironmentStatus(settings.aiProvider);
    const topics = getAllTopics(db).map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      lifecycle: t.lifecycle,
      trendScore: t.trendScore,
      confidence: t.confidence,
      growthVelocity: t.growthVelocity,
      recentMentions: t.recentMentions,
      mentionCount: t.mentionCount,
      origins: t.origins,
      flags: t.breakdown.flags,
    }));

    const executive = await getOrGenerateExecutiveInsight(db, false);
    const targetId = topicId || topics[0]?.id || "";
    const topicInsight =
      scope === "topic" && targetId
        ? await getOrGenerateTopicInsight(db, targetId, false)
        : targetId
          ? await getOrGenerateTopicInsight(db, targetId, false)
          : null;

    return NextResponse.json({
      aiStatus,
      executive,
      topicInsight,
      topics,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load AI insights" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getReadyDb();
    const body = (await request.json()) as {
      scope?: "executive" | "topic";
      topicId?: string;
      forceRefresh?: boolean;
    };
    const scope = body?.scope === "topic" ? "topic" : "executive";
    const force = body?.forceRefresh !== false;

    if (scope === "topic") {
      if (!body?.topicId) {
        return NextResponse.json({ error: "topicId is required" }, { status: 400 });
      }
      const insight = await getOrGenerateTopicInsight(db, body.topicId, force);
      if (!insight) {
        return NextResponse.json({ error: "Topic not found" }, { status: 404 });
      }
      return NextResponse.json({ insight });
    }

    const insight = await getOrGenerateExecutiveInsight(db, force);
    return NextResponse.json({ insight });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate insight" },
      { status: 500 },
    );
  }
}
