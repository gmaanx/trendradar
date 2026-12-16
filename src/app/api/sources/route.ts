import { NextResponse } from "next/server";
import {
  getAppSettings,
  getCollectionRuns,
  getLastSuccessfulSync,
  getOriginCounts,
} from "@/lib/db/repository";
import { getAdapterStatuses, getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getReadyDb();
    const settings = getAppSettings(db);
    return NextResponse.json({
      adapters: getAdapterStatuses(db),
      runs: getCollectionRuns(db, 30),
      lastSync: getLastSuccessfulSync(db),
      origins: getOriginCounts(db),
      replayState: settings.replayState,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load sources" },
      { status: 500 },
    );
  }
}
