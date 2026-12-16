import { NextResponse } from "next/server";
import { SAMPLE_CSV_TEMPLATE } from "@/lib/collectors/csv";

export const runtime = "nodejs";

export async function GET() {
  return new NextResponse(SAMPLE_CSV_TEMPLATE, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="trendradar-sample-import.csv"',
    },
  });
}
