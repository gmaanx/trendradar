import { describe, expect, it } from "vitest";
import { generateDemoSeedDataset } from "@/lib/collectors/demo";
import { normalizeRecord } from "@/lib/collectors/normalize";
import { clusterPosts } from "@/lib/engine/clustering";
import {
  scoreAllClusters,
  scoreTopicCluster,
  winsorizeEngagement,
} from "@/lib/engine/scoring";
import { DEFAULT_SCORING_WEIGHTS, type NormalizedPost } from "@/lib/types";

function makePost(overrides: Partial<{
  postId: string;
  platform: string;
  title: string;
  content: string;
  topicHint: string;
  publishedAt: string;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
}>): NormalizedPost {
  const { post } = normalizeRecord({
    platform: overrides.platform ?? "reddit",
    postId: overrides.postId ?? `p_${Math.random().toString(36).slice(2)}`,
    title: overrides.title ?? "Sample post",
    content: overrides.content ?? "Sample body text for clustering.",
    topicHint: overrides.topicHint ?? "",
    publishedAt: overrides.publishedAt ?? "2026-12-12T12:00:00Z",
    likes: overrides.likes === undefined ? 50 : overrides.likes,
    comments: overrides.comments === undefined ? 10 : overrides.comments,
    shares: overrides.shares === undefined ? 5 : overrides.shares,
    views: overrides.views === undefined ? 1000 : overrides.views,
    origin: "simulated",
  });
  return post!;
}

describe("winsorization & edge-case scoring", () => {
  it("caps extreme viral engagement outliers while leaving normal posts intact", () => {
    const values = [80, 95, 110, 120, 140, 150, 90_000];
    const result = winsorizeEngagement(values);
    expect(result.outlierCount).toBe(1);
    expect(result.capped[6]).toBeLessThan(1_000);
    expect(result.capped.slice(0, 6)).toEqual(values.slice(0, 6));
  });

  it("handles zero baseline and missing metrics without Infinity or NaN", () => {
    const posts = [1, 2].map((i) =>
      makePost({
        postId: `tiny_${i}`,
        topicHint: "Tiny Signal",
        publishedAt: `2026-12-${11 + i}T10:00:00Z`,
        likes: null,
        comments: null,
        shares: null,
        views: null,
      }),
    );
    const [cluster] = clusterPosts(posts);
    const scored = scoreTopicCluster(cluster, {
      asOfMs: Date.parse("2026-12-13T18:00:00Z"),
    });

    expect(Number.isFinite(scored.growthVelocity)).toBe(true);
    expect(Number.isFinite(scored.engagementVelocity)).toBe(true);
    expect(Number.isFinite(scored.trendScore)).toBe(true);
    expect(scored.breakdown.flags.zeroBaselineSmoothed).toBe(true);
    expect(scored.breakdown.flags.lowSampleSize).toBe(true);
    expect(scored.breakdown.flags.dataCompletenessPct).toBe(0);
    expect(scored.confidence).toBeLessThan(35);
    expect(scored.trendScore).toBeLessThan(35);
  });

  it("reduces confidence when engagement metrics are missing", () => {
    const completePosts = Array.from({ length: 12 }, (_, i) =>
      makePost({
        postId: `c_${i}`,
        platform: i % 2 === 0 ? "youtube" : "reddit",
        topicHint: "Complete Topic",
        publishedAt: `2026-12-${String(2 + i).padStart(2, "0")}T12:00:00Z`,
        likes: 120,
        comments: 20,
        shares: 10,
        views: 5000,
      }),
    );
    const sparsePosts = completePosts.map((p, i) => ({
      ...p,
      postId: `s_${i}`,
      dedupKey: `${p.platform}:s_${i}`,
      metrics: { likes: 120, comments: null, shares: null, views: null },
    }));

    const asOfMs = Date.parse("2026-12-13T18:00:00Z");
    const cScore = scoreTopicCluster(clusterPosts(completePosts)[0], { asOfMs });
    const sScore = scoreTopicCluster(clusterPosts(sparsePosts)[0], { asOfMs });
    expect(cScore.confidence).toBeGreaterThan(sScore.confidence);
  });

  it("keeps explainable factor points consistent with rawWeightedScore and finalScore", () => {
    const posts = Array.from({ length: 15 }, (_, i) =>
      makePost({
        postId: `ex_${i}`,
        platform: i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community",
        topicHint: "Explainable Check",
        publishedAt: `2026-12-${String(Math.min(13, 1 + Math.floor(i * 0.85))).padStart(2, "0")}T12:00:00Z`,
      }),
    );
    const [cluster] = clusterPosts(posts);
    const scored = scoreTopicCluster(cluster, {
      asOfMs: Date.parse("2026-12-13T18:00:00Z"),
    });

    const sumWeighted = scored.breakdown.factors.reduce((a, f) => a + f.weightedPoints, 0);
    const sumEffective = scored.breakdown.factors.reduce((a, f) => a + f.effectivePoints, 0);
    expect(Math.abs(sumWeighted - scored.breakdown.rawWeightedScore)).toBeLessThan(0.2);
    expect(Math.abs(sumEffective - scored.breakdown.finalScore)).toBeLessThan(0.25);
  });
});

describe("hybrid TF-IDF clustering", () => {
  it("attaches untagged posts to semantically matching anchored clusters and creates new clusters for novel topics", () => {
    const posts = [
      makePost({
        postId: "a1",
        topicHint: "Sodium-Ion Home Batteries",
        title: "Sodium-ion home battery cold weather test",
        content: "Testing residential sodium-ion battery storage packs at -15C inverter discharge.",
      }),
      makePost({
        postId: "a2",
        topicHint: "Sodium-Ion Home Batteries",
        title: "Sodium-ion residential battery UL9540A certification",
        content: "Solar installers reviewing sodium-ion battery cabinet pricing versus heated LFP.",
      }),
      makePost({
        postId: "u1",
        topicHint: "",
        title: "Unboxing a 10kWh sodium-ion home battery",
        content: "Comparing sodium-ion battery discharge curves in an unheated garage with a hybrid inverter.",
      }),
      makePost({
        postId: "u2",
        topicHint: "",
        title: "Quantum photonic waveguide lithography breakthrough",
        content: "Cryogenic silicon nitride photonic waveguide resonators improved entanglement fidelity.",
      }),
      makePost({
        postId: "u3",
        topicHint: "",
        title: "New photonic waveguide chip fabrication notes",
        content: "Low-loss silicon nitride photonic waveguide resonators in quantum optical processors.",
      }),
    ];

    const clusters = clusterPosts(posts, 0.16);
    const sodium = clusters.find((c) => c.id === "sodium-ion-home-batteries");
    expect(sodium).toBeDefined();
    expect(sodium!.posts.map((p) => p.postId)).toContain("u1");

    const novel = clusters.find(
      (c) => c.id !== "sodium-ion-home-batteries" && c.posts.some((p) => p.postId === "u2"),
    );
    expect(novel).toBeDefined();
    expect(novel!.posts.map((p) => p.postId)).toContain("u3");
  });
});

describe("deterministic 36-day demo dataset separation", () => {
  it("distinguishes all six required trend archetypes through actual computation", () => {
    const { records } = generateDemoSeedDataset();
    // Deduplicate like ingestion pipeline
    const seenKeys = new Set<string>();
    const seenHashes = new Set<string>();
    const posts: NormalizedPost[] = [];
    for (const r of records) {
      const { post } = normalizeRecord(r);
      if (!post) continue;
      if (seenKeys.has(post.dedupKey) || seenHashes.has(post.contentHash)) continue;
      seenKeys.add(post.dedupKey);
      seenHashes.add(post.contentHash);
      posts.push(post);
    }

    const clusters = clusterPosts(posts);
    const scored = scoreAllClusters(clusters, posts);
    const byId = new Map(scored.map((t) => [t.id, t]));

    const accelerating = byId.get("local-first-ai-coding-agents")!;
    const emerging = byId.get("sodium-ion-home-batteries")!;
    const established = byId.get("smart-ring-recovery-metrics")!;
    const declining = byId.get("no-code-nft-storefronts")!;
    const falsePositive = byId.get("acoustic-glass-keyboards")!;
    const tempSpike = byId.get("ultrasonic-coffee-tumbler")!;

    expect(accelerating.lifecycle).toBe("Accelerating");
    expect(emerging.lifecycle).toBe("Emerging");
    expect(established.lifecycle).toBe("Established");
    expect(declining.lifecycle).toBe("Declining");
    expect(declining.breakdown.flags.spikeDecayDetected).toBe(false);
    expect(falsePositive.breakdown.flags.lowSampleSize).toBe(true);
    expect(tempSpike.breakdown.flags.outlierWinsorizedCount).toBeGreaterThanOrEqual(1);
    expect(tempSpike.breakdown.flags.spikeDecayDetected).toBe(true);

    // Accelerating & emerging outrank established, declining, false positive, and decayed spike
    expect(accelerating.trendScore).toBeGreaterThan(established.trendScore);
    expect(emerging.trendScore).toBeGreaterThan(established.trendScore);
    expect(emerging.trendScore).toBeGreaterThan(falsePositive.trendScore);
    expect(emerging.trendScore).toBeGreaterThan(tempSpike.trendScore);
    expect(established.trendScore).toBeGreaterThan(declining.trendScore);

    // Low-volume false positive does NOT dominate top 3
    const top3Ids = scored.slice(0, 3).map((t) => t.id);
    expect(top3Ids).not.toContain("acoustic-glass-keyboards");
    expect(top3Ids).not.toContain("ultrasonic-coffee-tumbler");

    // Changing scoring weights alters computed score meaningfully
    const noveltyHeavy = scoreAllClusters(clusters, posts, {
      ...DEFAULT_SCORING_WEIGHTS,
      novelty: 0.75,
      growthVelocity: 0.05,
      growthAcceleration: 0.05,
      engagementVelocity: 0.05,
      crossPlatform: 0.05,
      volumeSupport: 0.05,
    });
    const estNovelty = noveltyHeavy.find((t) => t.id === "smart-ring-recovery-metrics")!;
    expect(estNovelty.trendScore).not.toBe(established.trendScore);
  });
});
