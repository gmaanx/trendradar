import type { SourceQueryConfig } from "@/lib/types";
import { fetchWithRetry, HttpRequestError } from "./http";
import type { AdapterFetchResult, RawSourceRecord, SourceAdapter } from "./types";

interface RedditListingChild {
  data?: {
    id?: string;
    title?: string;
    selftext?: string;
    author?: string;
    subreddit?: string;
    created_utc?: number;
    ups?: number;
    score?: number;
    num_comments?: number;
    num_crossposts?: number;
    permalink?: string;
  };
}

async function fetchRedditAccessToken(
  clientId: string,
  clientSecret: string,
  userAgent: string,
): Promise<string> {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const body = new URLSearchParams({ grant_type: "client_credentials" });

  const response = await fetchWithRetry("https://www.reddit.com/api/v1/access_token", {
    init: {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": userAgent,
      },
      body: body.toString(),
    },
  });

  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) {
    throw new Error("Reddit OAuth token response did not contain access_token");
  }
  return payload.access_token;
}

export const redditAdapter: SourceAdapter = {
  meta: {
    id: "reddit",
    name: "Reddit OAuth2 API",
    origin: "live",
    supported: true,
    description:
      "Authenticates with Reddit OAuth2 application-only credentials to read matching submissions from configured subreddits.",
    requiredEnvVars: ["REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET"],
  },

  isConfigured(): boolean {
    return Boolean(
      process.env.REDDIT_CLIENT_ID?.trim() &&
        process.env.REDDIT_CLIENT_SECRET?.trim(),
    );
  },

  async fetch(queries: SourceQueryConfig): Promise<AdapterFetchResult> {
    const clientId = process.env.REDDIT_CLIENT_ID?.trim();
    const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
    const userAgent =
      process.env.REDDIT_USER_AGENT?.trim() || "TrendRadar/1.0 (social-listening-prototype)";

    if (!clientId || !clientSecret) {
      return {
        status: "skipped",
        records: [],
        message:
          "Skipped: REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET are not configured. Add them in .env.local for live Reddit access.",
      };
    }

    const subreddits = (queries.redditSubreddits ?? [])
      .map((s) => s.replace(/^r\//i, "").replace(/[^a-zA-Z0-9_]/g, "").trim())
      .filter(Boolean)
      .slice(0, 6);
    const targetMulti = subreddits.length > 0 ? subreddits.join("+") : "technology+programming";
    const query = queries.redditQuery.trim();
    const limit = Math.min(Math.max(1, queries.redditLimit || 20), 50);

    try {
      const token = await fetchRedditAccessToken(clientId, clientSecret, userAgent);
      const endpoint = query
        ? `https://oauth.reddit.com/r/${targetMulti}/search?${new URLSearchParams({
            q: query,
            restrict_sr: "1",
            sort: "new",
            t: "month",
            limit: String(limit),
          }).toString()}`
        : `https://oauth.reddit.com/r/${targetMulti}/new?limit=${limit}`;

      const response = await fetchWithRetry(endpoint, {
        init: {
          headers: {
            Authorization: `Bearer ${token}`,
            "User-Agent": userAgent,
          },
        },
      });

      const json = (await response.json()) as {
        data?: { children?: RedditListingChild[] };
      };
      const children = json.data?.children ?? [];
      const collectedAt = new Date().toISOString();

      const records: RawSourceRecord[] = children
        .filter((child) => Boolean(child.data?.id))
        .map((child) => {
          const d = child.data!;
          return {
            platform: "reddit",
            postId: d.id!,
            title: d.title ?? "",
            content: d.selftext?.trim() || d.title || "",
            author: d.author ? `u/${d.author}` : "",
            publishedAt: d.created_utc ? d.created_utc * 1000 : collectedAt,
            likes: d.score ?? d.ups ?? null,
            comments: d.num_comments ?? null,
            shares: d.num_crossposts ?? null,
            views: null,
            sourceUrl: d.permalink ? `https://www.reddit.com${d.permalink}` : "",
            collectedAt,
            origin: "live",
            rawMetadata: { subreddit: d.subreddit ?? "" },
          };
        });

      return {
        status: "success",
        records,
        message: `Fetched ${records.length} live Reddit submissions from r/${targetMulti}.`,
      };
    } catch (error) {
      const detail =
        error instanceof HttpRequestError
          ? error.status === 401
            ? "HTTP 401 — verify Reddit client ID/secret."
            : error.status === 429
              ? "HTTP 429 — Reddit rate limit reached after retries."
              : error.message
          : error instanceof Error
            ? error.message
            : "Unknown Reddit collection error";
      return {
        status: "error",
        records: [],
        message: `Reddit sync failed: ${detail}`,
      };
    }
  },
};
