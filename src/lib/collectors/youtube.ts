import type { SourceQueryConfig } from "@/lib/types";
import { fetchWithRetry, HttpRequestError } from "./http";
import type { AdapterFetchResult, RawSourceRecord, SourceAdapter } from "./types";

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
  };
}

interface YouTubeVideoItem {
  id?: string;
  statistics?: {
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  };
}

export const youtubeAdapter: SourceAdapter = {
  meta: {
    id: "youtube",
    name: "YouTube Data API v3",
    origin: "live",
    supported: true,
    description:
      "Fetches recent matching videos and public engagement statistics (views, likes, comments) via the official YouTube Data API v3.",
    requiredEnvVars: ["YOUTUBE_API_KEY"],
  },

  isConfigured(): boolean {
    return Boolean(process.env.YOUTUBE_API_KEY?.trim());
  },

  async fetch(queries: SourceQueryConfig): Promise<AdapterFetchResult> {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      return {
        status: "skipped",
        records: [],
        message:
          "Skipped: YOUTUBE_API_KEY is not configured. Add it in .env.local to collect live YouTube videos.",
      };
    }

    const query = queries.youtubeQuery.trim() || "emerging technology trends";
    const maxResults = Math.min(Math.max(1, queries.youtubeMaxResults || 15), 25);

    try {
      const searchParams = new URLSearchParams({
        part: "snippet",
        type: "video",
        order: "date",
        maxResults: String(maxResults),
        q: query,
        relevanceLanguage: "en",
        key: apiKey,
      });

      const searchRes = await fetchWithRetry(
        `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
      );
      const searchJson = (await searchRes.json()) as { items?: YouTubeSearchItem[] };
      const items = searchJson.items ?? [];
      const videoIds = items
        .map((item) => item.id?.videoId)
        .filter((id): id is string => Boolean(id));

      if (videoIds.length === 0) {
        return {
          status: "success",
          records: [],
          message: `YouTube Data API returned 0 matching videos for query "${query}".`,
        };
      }

      const statsMap = new Map<string, YouTubeVideoItem["statistics"]>();
      const statsParams = new URLSearchParams({
        part: "statistics",
        id: videoIds.join(","),
        key: apiKey,
      });

      const statsRes = await fetchWithRetry(
        `https://www.googleapis.com/youtube/v3/videos?${statsParams.toString()}`,
      );
      const statsJson = (await statsRes.json()) as { items?: YouTubeVideoItem[] };
      for (const video of statsJson.items ?? []) {
        if (video.id) statsMap.set(video.id, video.statistics);
      }

      const collectedAt = new Date().toISOString();
      const records: RawSourceRecord[] = items
        .filter((item) => Boolean(item.id?.videoId))
        .map((item) => {
          const videoId = item.id!.videoId!;
          const stats = statsMap.get(videoId);
          return {
            platform: "youtube",
            postId: videoId,
            title: item.snippet?.title ?? "",
            content: item.snippet?.description || item.snippet?.title || "",
            author: item.snippet?.channelTitle ?? "",
            publishedAt: item.snippet?.publishedAt ?? collectedAt,
            views: stats?.viewCount ?? null,
            likes: stats?.likeCount ?? null,
            comments: stats?.commentCount ?? null,
            shares: null,
            sourceUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
            collectedAt,
            origin: "live",
            rawMetadata: { query },
          };
        });

      return {
        status: "success",
        records,
        message: `Fetched ${records.length} live YouTube videos for "${query}".`,
      };
    } catch (error) {
      const detail =
        error instanceof HttpRequestError
          ? error.status === 403
            ? "HTTP 403 — check YouTube API quota or key restrictions."
            : error.status === 429
              ? "HTTP 429 — rate limited after retries."
              : error.message
          : error instanceof Error
            ? error.message
            : "Unknown YouTube collection error";
      return {
        status: "error",
        records: [],
        message: `YouTube sync failed: ${detail}`,
      };
    }
  },
};
