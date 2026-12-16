import { slugify } from "@/lib/collectors/normalize";
import type { KeywordItem, NormalizedPost } from "@/lib/types";
import {
  applyIdf,
  buildIdf,
  buildTermFrequency,
  cosineSimilarity,
  extractClusterKeywords,
  type SparseVector,
  titleCase,
} from "./keywords";

export interface TopicCluster {
  id: string;
  name: string;
  category: string;
  posts: NormalizedPost[];
  keywords: KeywordItem[];
}

interface InternalCluster {
  id: string;
  name: string;
  category: string;
  posts: NormalizedPost[];
  sumVector: SparseVector;
  anchored: boolean;
}

function addVector(target: SparseVector, source: SparseVector): void {
  for (const [term, val] of source.entries()) {
    target.set(term, (target.get(term) ?? 0) + val);
  }
}

function inferCategory(name: string, sampleText: string, explicit?: string): string {
  if (explicit && explicit.trim()) return explicit.trim();
  const hay = `${name} ${sampleText}`.toLowerCase();
  if (/\b(mcp|security|oauth|cve|sandbox|prompt injection|appsec|threat)\b/.test(hay)) {
    return "Cybersecurity";
  }
  if (/\b(coding agent|llm|ide|monorepo|typescript|quantized|developer|ai)\b/.test(hay)) {
    return "Developer Tools";
  }
  if (/\b(battery|batteries|solar|sodium|lfp|grid|inverter|energy|microgrid)\b/.test(hay)) {
    return "Clean Energy";
  }
  if (/\b(cooler|thermal|silicon|nvme|chip|laptop|keyboard|hardware|vapor)\b/.test(hay)) {
    return "Hardware";
  }
  if (/\b(ring|wearable|hrv|sleep|fitness|health)\b/.test(hay)) {
    return "Consumer Wearables";
  }
  if (/\b(finops|kubernetes|cloud|billing|infrastructure|gpu spend)\b/.test(hay)) {
    return "Cloud Infrastructure";
  }
  if (/\b(nft|web3|mint|wallet|token)\b/.test(hay)) {
    return "Web3 Commerce";
  }
  if (/\b(coffee|tumbler|gadget|consumer|kitchen)\b/.test(hay)) {
    return "Consumer Gadgets";
  }
  return "General Tech";
}

function deriveClusterLabel(posts: NormalizedPost[], keywords: KeywordItem[]): string {
  const bestBigram = keywords.find((k) => k.term.includes(" "));
  if (bestBigram) return titleCase(bestBigram.term);
  const topTwo = keywords.slice(0, 2).map((k) => k.term);
  if (topTwo.length > 0) return titleCase(topTwo.join(" "));
  return posts[0]?.title.slice(0, 48) || "Unclassified Topic";
}

/**
 * Deterministic hybrid topic clustering:
 * 1. Posts carrying a non-empty `topicHint` (from CSV taxonomy or structured sources)
 *    seed canonical anchored clusters.
 * 2. Untagged posts (e.g. live YouTube/Reddit API search hits or unlabeled CSV imports)
 *    are matched against existing cluster TF-IDF centroids via cosine similarity.
 * 3. Remaining novel untagged posts form new single-pass TF-IDF clusters named from
 *    their highest-scoring distinctive bigrams/unigrams.
 */
export function clusterPosts(
  posts: NormalizedPost[],
  similarityThreshold = 0.2,
): TopicCluster[] {
  if (posts.length === 0) return [];

  // Sort deterministically so clustering is reproducible regardless of DB row order.
  const ordered = [...posts].sort(
    (a, b) =>
      a.publishedAt.localeCompare(b.publishedAt) ||
      a.dedupKey.localeCompare(b.dedupKey),
  );

  const docTexts = ordered.map(
    (p) => `${p.topicHint ? `${p.topicHint} ${p.topicHint} ` : ""}${p.title} ${p.title} ${p.content}`,
  );
  const tfDocs = docTexts.map(buildTermFrequency);
  const idf = buildIdf(tfDocs);
  const tfidfDocs = tfDocs.map((tf) => applyIdf(tf, idf));

  const anchoredById = new Map<string, InternalCluster>();
  const untaggedIndices: number[] = [];

  for (let i = 0; i < ordered.length; i++) {
    const post = ordered[i];
    const hint = post.topicHint.trim();
    if (!hint) {
      untaggedIndices.push(i);
      continue;
    }
    const id = slugify(hint);
    if (!id) {
      untaggedIndices.push(i);
      continue;
    }
    let cluster = anchoredById.get(id);
    if (!cluster) {
      const metaCategory =
        typeof post.rawMetadata?.category === "string"
          ? post.rawMetadata.category
          : undefined;
      cluster = {
        id,
        name: hint,
        category: inferCategory(hint, post.title, metaCategory),
        posts: [],
        sumVector: new Map(),
        anchored: true,
      };
      anchoredById.set(id, cluster);
    }
    cluster.posts.push(post);
    addVector(cluster.sumVector, tfidfDocs[i]);
  }

  const allClusters: InternalCluster[] = Array.from(anchoredById.values());

  for (const idx of untaggedIndices) {
    const post = ordered[idx];
    const vec = tfidfDocs[idx];
    let bestCluster: InternalCluster | null = null;
    let bestSim = 0;

    for (const cluster of allClusters) {
      const sim = cosineSimilarity(vec, cluster.sumVector);
      if (sim > bestSim) {
        bestSim = sim;
        bestCluster = cluster;
      }
    }

    if (bestCluster && bestSim >= similarityThreshold) {
      bestCluster.posts.push(post);
      addVector(bestCluster.sumVector, vec);
    } else {
      const tempId = `discovered-${slugify(post.title).slice(0, 32) || post.postId.slice(0, 16)}`;
      let uniqueId = tempId;
      let suffix = 2;
      while (allClusters.some((c) => c.id === uniqueId)) {
        uniqueId = `${tempId}-${suffix++}`;
      }
      const newCluster: InternalCluster = {
        id: uniqueId,
        name: "",
        category: "",
        posts: [post],
        sumVector: new Map(vec),
        anchored: false,
      };
      allClusters.push(newCluster);
    }
  }

  const corpusTexts = allClusters.map((c) =>
    c.posts.map((p) => `${p.title} ${p.content}`),
  );

  const usedIds = new Set<string>();
  return allClusters.map((cluster, idx) => {
    const keywords = extractClusterKeywords(corpusTexts[idx], corpusTexts, 10);
    const name = cluster.anchored
      ? cluster.name
      : deriveClusterLabel(cluster.posts, keywords);
    const baseId = cluster.anchored ? cluster.id : slugify(name) || cluster.id;
    let finalId = baseId;
    let counter = 2;
    while (usedIds.has(finalId)) {
      finalId = `${baseId}-${counter++}`;
    }
    usedIds.add(finalId);

    const category =
      cluster.category ||
      inferCategory(name, corpusTexts[idx].slice(0, 3).join(" "));

    return {
      id: finalId,
      name,
      category,
      posts: cluster.posts,
      keywords,
    };
  });
}
