import { NextRequest, NextResponse } from "next/server";
import { acknowledgeAlert } from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid alert ID" }, { status: 400 });
    }
    const body = (await request.json().catch(() => ({}))) as { acknowledged?: boolean };
    const db = getReadyDb();
    const updated = acknowledgeAlert(db, numericId, body.acknowledged !== false);
    if (!updated) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    return NextResponse.json({ alert: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update alert" },
      { status: 500 },
    );
  }
}
