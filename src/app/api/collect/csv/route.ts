import { NextRequest, NextResponse } from "next/server";
import { getReadyDb, importCsvText } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: NextRequest) {
  try {
    const db = getReadyDb();
    const contentType = request.headers.get("content-type") || "";
    let csvText = "";
    let filename = "pasted.csv";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Expected a CSV file in form field 'file'." },
          { status: 400 },
        );
      }
      if (file.size > MAX_CSV_BYTES) {
        return NextResponse.json(
          { error: "CSV file exceeds 2 MB prototype limit." },
          { status: 413 },
        );
      }
      filename = file.name || "upload.csv";
      csvText = await file.text();
    } else {
      const body = (await request.json()) as { csv?: string; filename?: string };
      csvText = body?.csv ?? "";
      filename = body?.filename || "pasted.csv";
    }

    if (!csvText.trim()) {
      return NextResponse.json(
        { error: "CSV payload is empty." },
        { status: 400 },
      );
    }
    if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
      return NextResponse.json(
        { error: "CSV payload exceeds 2 MB prototype limit." },
        { status: 413 },
      );
    }

    const result = importCsvText(db, csvText, filename);
    return NextResponse.json({
      run: result.run,
      parseErrors: result.parseErrors,
      rejectionReasons: result.rejectionReasons,
      newAlertsCount: result.newAlerts.length,
      topicsCount: result.topics.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "CSV import failed" },
      { status: 500 },
    );
  }
}
