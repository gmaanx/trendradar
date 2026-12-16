import { NextResponse } from "next/server";
import { advanceDemoReplay, getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const db = getReadyDb();
    const result = advanceDemoReplay(db);
    if ("exhausted" in result) {
      return NextResponse.json(
        {
          exhausted: true,
          maxSteps: result.maxSteps,
          message: `All ${result.maxSteps} deterministic replay batches have already been applied. Reset the demo dataset to replay from Step 0.`,
        },
        { status: 200 },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Demo replay failed" },
      { status: 500 },
    );
  }
}
