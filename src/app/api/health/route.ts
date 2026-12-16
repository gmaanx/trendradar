import { NextResponse } from "next/server";
import { getAIEnvironmentStatus } from "@/lib/ai/service";
import { resolveDbPath } from "@/lib/db";
import {
  getAllTopics,
  getAppSettings,
  getOriginCounts,
  getUnacknowledgedAlertCount,
} from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getReadyDb();
    const origins = getOriginCounts(db);
    const topics = getAllTopics(db);
    const settings = getAppSettings(db);
    const ai = getAIEnvironmentStatus(settings.aiProvider);
    const unacknowledgedAlerts = getUnacknowledgedAlertCount(db);

    return NextResponse.json({
      status: "ok",
      database: resolveDbPath().endsWith(".db") ? "sqlite" : resolveDbPath(),
      totalPosts: origins.live + origins.imported + origins.simulated,
      origins,
      topicCount: topics.length,
      unacknowledgedAlerts,
      replayState: settings.replayState,
      ai: {
        activeProvider: ai.activeProvider,
        activeModel: ai.activeModel,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 500 },
    );
  }
}
