import { NextRequest, NextResponse } from "next/server";
import { getOrGenerateTopicInsight } from "@/lib/ai/service";
import {
  getAllTopics,
  getRepresentativePosts,
  getTopicById,
} from "@/lib/db/repository";
import { getReadyDb } from "@/lib/services/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const db = getReadyDb();
    const topic = getTopicById(db, id);
    if (!topic) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const allTopics = getAllTopics(db);
    const rank = allTopics.findIndex((t) => t.id === topic.id) + 1;
    const posts = getRepresentativePosts(db, topic.id, 15);
    const insight = await getOrGenerateTopicInsight(db, topic.id, false);

    return NextResponse.json({
      topic,
      rank,
      totalTopics: allTopics.length,
      posts,
      insight,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load topic details" },
      { status: 500 },
    );
  }
}
