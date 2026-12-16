import { NextResponse } from "next/server";
import { getReadyDb, resetDemoDataset } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const db = getReadyDb();
    const result = resetDemoDataset(db);
    return NextResponse.json({ status: "reset", ...result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to reset demo dataset" },
      { status: 500 },
    );
  }
}
