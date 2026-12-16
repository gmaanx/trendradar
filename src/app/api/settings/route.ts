import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIEnvironmentStatus } from "@/lib/ai/service";
import { getAppSettings, setSettingValue } from "@/lib/db/repository";
import { getReadyDb, recomputeTrendsAndAlerts } from "@/lib/services/pipeline";
import { normalizeWeights } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SettingsPatchSchema = z.object({
  scoringWeights: z
    .object({
      growthVelocity: z.coerce.number().min(0).max(100),
      growthAcceleration: z.coerce.number().min(0).max(100),
      engagementVelocity: z.coerce.number().min(0).max(100),
      novelty: z.coerce.number().min(0).max(100),
      crossPlatform: z.coerce.number().min(0).max(100),
      volumeSupport: z.coerce.number().min(0).max(100),
    })
    .optional(),
  windows: z
    .object({
      recentDays: z.coerce.number().int().min(3).max(21),
      baselineDays: z.coerce.number().int().min(7).max(90),
      subWindowDays: z.coerce.number().int().min(2).max(10),
    })
    .optional(),
  aiProvider: z.enum(["auto", "gemini", "openai", "rule-based"]).optional(),
  sourceQueries: z
    .object({
      youtubeQuery: z.string().trim().min(1).max(200),
      youtubeMaxResults: z.coerce.number().int().min(1).max(25),
      redditSubreddits: z.array(z.string().trim().min(1).max(40)).max(6),
      redditQuery: z.string().trim().max(200),
      redditLimit: z.coerce.number().int().min(1).max(50),
    })
    .optional(),
});

function getCredentialFlags() {
  return {
    youtubeApiKey: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
    redditClientId: Boolean(process.env.REDDIT_CLIENT_ID?.trim()),
    redditClientSecret: Boolean(process.env.REDDIT_CLIENT_SECRET?.trim()),
    geminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openaiApiKey: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };
}

export async function GET() {
  try {
    const db = getReadyDb();
    const settings = getAppSettings(db);
    return NextResponse.json({
      settings,
      aiStatus: getAIEnvironmentStatus(settings.aiProvider),
      credentials: getCredentialFlags(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load settings" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const raw = await request.json();
    const parsed = SettingsPatchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getReadyDb();
    let shouldRecompute = false;

    if (parsed.data.scoringWeights) {
      const normalized = normalizeWeights(parsed.data.scoringWeights);
      setSettingValue(db, "scoring_weights", normalized);
      shouldRecompute = true;
    }
    if (parsed.data.windows) {
      const safeWindows = {
        recentDays: parsed.data.windows.recentDays,
        baselineDays: parsed.data.windows.baselineDays,
        subWindowDays: Math.min(
          parsed.data.windows.subWindowDays,
          Math.max(2, parsed.data.windows.recentDays - 1),
        ),
      };
      setSettingValue(db, "windows", safeWindows);
      shouldRecompute = true;
    }
    if (parsed.data.aiProvider) {
      setSettingValue(db, "ai_provider", parsed.data.aiProvider);
    }
    if (parsed.data.sourceQueries) {
      setSettingValue(db, "source_queries", parsed.data.sourceQueries);
    }

    const recomputed = shouldRecompute ? recomputeTrendsAndAlerts(db) : null;
    const settings = getAppSettings(db);

    return NextResponse.json({
      settings,
      aiStatus: getAIEnvironmentStatus(settings.aiProvider),
      credentials: getCredentialFlags(),
      recomputed: shouldRecompute,
      newAlertsCount: recomputed?.newAlerts.length ?? 0,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save settings" },
      { status: 500 },
    );
  }
}
