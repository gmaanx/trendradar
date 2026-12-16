import { NextRequest, NextResponse } from "next/server";
import { getAllTopics } from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";
import { exportTrendsCsv, generateIntelligenceReport } from "@/lib/services/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getReadyDb();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";
    const range = searchParams.get("range") || "30d";

    if (format === "csv") {
      const topics = getAllTopics(db);
      const csv = exportTrendsCsv(topics);
      const dateTag = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="trendradar-report-${dateTag}.csv"`,
        },
      });
    }

    const report = await generateIntelligenceReport(db, range);
    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate report" },
      { status: 500 },
    );
  }
}
