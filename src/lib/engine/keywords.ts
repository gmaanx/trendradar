import type { KeywordItem } from "@/lib/types";

const STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "also", "am", "an",
  "and", "any", "are", "around", "as", "at", "be", "because", "been", "before",
  "being", "below", "between", "both", "but", "by", "can", "cannot", "could",
  "day", "days", "did", "do", "does", "doing", "down", "during", "each", "else",
  "ever", "every", "few", "first", "for", "from", "full", "further", "get",
  "had", "has", "have", "having", "he", "her", "here", "hers", "herself", "him",
  "himself", "his", "how", "i", "if", "in", "includes", "including", "into",
  "is", "it", "its", "itself", "just", "last", "less", "like", "made", "make",
  "many", "may", "me", "more", "most", "much", "must", "my", "myself", "new",
  "newly", "next", "no", "nor", "not", "now", "of", "off", "on", "once", "one",
  "only", "or", "other", "our", "ours", "ourselves", "out", "over", "own",
  "per", "post", "posts", "quick", "real", "really", "ref", "replay", "report",
  "reported", "review", "reviews", "same", "saw", "see", "seeing", "several",
  "shared", "she", "should", "show", "showing", "since", "so", "some", "spike",
  "still", "such", "team", "teams", "test", "tested", "testing", "than", "that",
  "the", "their", "theirs", "them", "themselves", "then", "there", "these",
  "they", "this", "those", "thread", "three", "through", "time", "to", "too",
  "two", "under", "until", "up", "update", "use", "used", "user", "users",
  "using", "versus", "very", "video", "vs", "was", "way", "we", "week", "weekly",
  "were", "what", "when", "where", "whether", "which", "while", "who", "whom",
  "why", "will", "with", "without", "would", "year", "yesterday", "you", "your",
  "yours", "yourself", "yourselves",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\[(?:ref|spike|replay)[^\]]*\]/gi, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9-]+/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^-+|-+$/g, ""))
    .filter((token) => {
      if (token.length < 3 || token.length > 28) return false;
      if (/^\d+$/.test(token)) return false;
      if (STOPWORDS.has(token)) return false;
      return true;
    });
}

export function extractTerms(text: string): string[] {
  const tokens = tokenize(text);
  const terms: string[] = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (a !== b && !STOPWORDS.has(a) && !STOPWORDS.has(b)) {
      terms.push(`${a} ${b}`);
    }
  }
  return terms;
}

export type SparseVector = Map<string, number>;

export function buildTermFrequency(text: string): SparseVector {
  const tf: SparseVector = new Map();
  const terms = extractTerms(text);
  if (terms.length === 0) return tf;
  for (const term of terms) {
    // Slightly boost bigrams because they carry sharper topical identity.
    const boost = term.includes(" ") ? 1.35 : 1.0;
    tf.set(term, (tf.get(term) ?? 0) + boost);
  }
  for (const [term, count] of tf.entries()) {
    tf.set(term, count / terms.length);
  }
  return tf;
}

export function buildIdf(documents: SparseVector[]): Map<string, number> {
  const df = new Map<string, number>();
  const totalDocs = Math.max(1, documents.length);
  for (const doc of documents) {
    for (const term of doc.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [term, freq] of df.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (freq + 1)) + 1);
  }
  return idf;
}

export function applyIdf(tf: SparseVector, idf: Map<string, number>): SparseVector {
  const vec: SparseVector = new Map();
  for (const [term, weight] of tf.entries()) {
    const factor = idf.get(term) ?? 1;
    vec.set(term, weight * factor);
  }
  return vec;
}

export function cosineSimilarity(a: SparseVector, b: SparseVector): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const val of a.values()) normA += val * val;
  for (const val of b.values()) normB += val * val;
  if (normA === 0 || normB === 0) return 0;

  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const [term, val] of smaller.entries()) {
    const other = larger.get(term);
    if (other !== undefined) {
      dot += val * other;
    }
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function extractClusterKeywords(
  clusterTexts: string[],
  corpusClusterTexts: string[][],
  topN = 10,
): KeywordItem[] {
  const clusterCounts = new Map<string, number>();
  for (const text of clusterTexts) {
    const uniqueInPost = new Set(extractTerms(text));
    for (const term of uniqueInPost) {
      clusterCounts.set(term, (clusterCounts.get(term) ?? 0) + 1);
    }
  }

  const totalClusters = Math.max(1, corpusClusterTexts.length);
  const clusterDf = new Map<string, number>();
  for (const texts of corpusClusterTexts) {
    const seen = new Set<string>();
    for (const text of texts) {
      for (const term of extractTerms(text)) seen.add(term);
    }
    for (const term of seen) {
      clusterDf.set(term, (clusterDf.get(term) ?? 0) + 1);
    }
  }

  const scored: KeywordItem[] = [];
  const postCount = Math.max(1, clusterTexts.length);

  for (const [term, count] of clusterCounts.entries()) {
    if (clusterTexts.length >= 4 && count < 2) continue;
    const tf = count / postCount;
    const idf = Math.log((totalClusters + 1) / ((clusterDf.get(term) ?? 1) + 0.5)) + 1;
    const bigramBoost = term.includes(" ") ? 1.25 : 1.0;
    scored.push({
      term,
      count,
      score: Math.round(tf * idf * bigramBoost * 100) / 100,
    });
  }

  scored.sort((a, b) => b.score - a.score || b.count - a.count || a.term.localeCompare(b.term));

  // Avoid keeping a redundant unigram immediately when its exact bigram dominates,
  // while still keeping crisp individual anchors.
  const selected: KeywordItem[] = [];
  for (const item of scored) {
    if (selected.length >= topN) break;
    selected.push(item);
  }
  return selected;
}

export function titleCase(phrase: string): string {
  return phrase
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length <= 3 && ["ai", "mcp", "nft", "gpu", "cpu", "api", "lfp", "hrv", "ssd"].includes(word.toLowerCase())) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}
