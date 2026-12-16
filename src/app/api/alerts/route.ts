import { NextResponse } from "next/server";
import {
  getAlertRules,
  getAlerts,
  getUnacknowledgedAlertCount,
} from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getReadyDb();
    return NextResponse.json({
      rules: getAlertRules(db),
      alerts: getAlerts(db, 100),
      unacknowledgedCount: getUnacknowledgedAlertCount(db),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load alerts" },
      { status: 500 },
    );
  }
}
