import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteAlertRule, updateAlertRule } from "@/lib/db/repository";
import { getReadyDb, recomputeTrendsAndAlerts } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PatchRuleSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  threshold: z.coerce.number().min(-100).max(10000).optional(),
  keyword: z.string().trim().max(80).optional(),
  minConfidence: z.coerce.number().min(0).max(100).optional(),
  severity: z.enum(["info", "warning", "critical"]).optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid rule ID" }, { status: 400 });
    }
    const raw = await request.json();
    const parsed = PatchRuleSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const db = getReadyDb();
    const rule = updateAlertRule(db, numericId, parsed.data);
    if (!rule) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }
    const { newAlerts } = recomputeTrendsAndAlerts(db);
    return NextResponse.json({ rule, newAlerts });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update alert rule" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid rule ID" }, { status: 400 });
    }
    const db = getReadyDb();
    const deleted = deleteAlertRule(db, numericId);
    if (!deleted) {
      return NextResponse.json({ error: "Alert rule not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id: numericId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete alert rule" },
      { status: 500 },
    );
  }
}
