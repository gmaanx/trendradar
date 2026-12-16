import { NextRequest, NextResponse } from "next/server";
import { getReadyDb, runLiveSync } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const db = getReadyDb();
    let adapterId = "all";
    try {
      const body = (await request.json()) as { adapter?: string };
      if (body?.adapter && typeof body.adapter === "string") {
        adapterId = body.adapter;
      }
    } catch {
      // Empty body defaults to all live adapters.
    }

    const result = await runLiveSync(db, adapterId);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Live sync failed" },
      { status: 500 },
    );
  }
}
