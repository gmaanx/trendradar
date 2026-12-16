import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAlertRule } from "@/lib/db/repository";
import { getReadyDb, recomputeTrendsAndAlerts } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateRuleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  ruleType: z.enum(["score_threshold", "growth_threshold", "keyword_watch"]),
  threshold: z.coerce.number().min(-100).max(10000),
  keyword: z.string().trim().max(80).optional().default(""),
  minConfidence: z.coerce.number().min(0).max(100).optional().default(40),
  severity: z.enum(["info", "warning", "critical"]).optional().default("warning"),
  enabled: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json();
    const parsed = CreateRuleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid alert rule payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    if (parsed.data.ruleType === "keyword_watch" && !parsed.data.keyword) {
      return NextResponse.json(
        { error: "Keyword is required for keyword_watch rules." },
        { status: 400 },
      );
    }

    const db = getReadyDb();
    const rule = createAlertRule(db, parsed.data);
    const { newAlerts } = recomputeTrendsAndAlerts(db);

    return NextResponse.json({ rule, newAlerts }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create alert rule" },
      { status: 500 },
    );
  }
}
