import { NextRequest, NextResponse } from "next/server";
import { getAllTopics, queryPosts } from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = getReadyDb();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const platform = searchParams.get("platform") || "all";
    const origin = searchParams.get("origin") || "all";
    const topicId = searchParams.get("topic") || "all";
    const limit = Number(searchParams.get("limit") || "30");
    const offset = Number(searchParams.get("offset") || "0");

    const result = queryPosts(db, {
      q,
      platform,
      origin,
      topicId,
      limit: Number.isFinite(limit) ? limit : 30,
      offset: Number.isFinite(offset) ? offset : 0,
    });

    const topics = getAllTopics(db).map((t) => ({ id: t.id, name: t.name }));

    return NextResponse.json({
      ...result,
      topics,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load posts" },
      { status: 500 },
    );
  }
}
