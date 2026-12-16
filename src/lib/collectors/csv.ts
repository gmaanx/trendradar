import type { RawSourceRecord } from "./types";

export interface CsvParseResult {
  records: RawSourceRecord[];
  errors: Array<{ row: number; reason: string }>;
  totalRows: number;
}

/**
 * RFC-4180-compatible CSV parser supporting quoted commas, escaped quotes (""),
 * and CRLF/LF line endings without external dependencies.
 */
export function parseCsvMatrix(input: string): string[][] {
  const cleaned = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().trim().replace(/[\s-]+/g, "_");
}

function pickField(
  map: Record<string, string>,
  aliases: string[],
): string | undefined {
  for (const alias of aliases) {
    const val = map[alias];
    if (val !== undefined && val !== "") return val;
  }
  return undefined;
}

export function parseCsvRecords(csvText: string): CsvParseResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      records: [],
      errors: [{ row: 1, reason: "CSV must include a header row and at least one data row." }],
      totalRows: 0,
    };
  }

  const headers = matrix[0].map(normalizeHeader);
  const collectedAt = new Date().toISOString();
  const records: RawSourceRecord[] = [];
  const errors: Array<{ row: number; reason: string }> = [];

  for (let i = 1; i < matrix.length; i++) {
    const values = matrix[i];
    const rowNumber = i + 1;
    const map: Record<string, string> = {};
    headers.forEach((h, idx) => {
      map[h] = values[idx] ?? "";
    });

    const content = pickField(map, ["content", "text", "body", "description", "message"]);
    const title = pickField(map, ["title", "headline", "subject"]);
    const publishedAt = pickField(map, [
      "published_at",
      "published",
      "timestamp",
      "created_at",
      "date",
    ]);

    if (!content && !title) {
      errors.push({ row: rowNumber, reason: "Missing content/text/title column value." });
      continue;
    }
    if (!publishedAt) {
      errors.push({ row: rowNumber, reason: "Missing published_at/date column value." });
      continue;
    }

    records.push({
      platform: pickField(map, ["platform", "source", "network", "channel"]) ?? "csv",
      postId: pickField(map, ["post_id", "id", "external_id"]) ?? "",
      title: title ?? "",
      content: content ?? title ?? "",
      author: pickField(map, ["author", "user", "handle", "channel_name"]) ?? "",
      topicHint: pickField(map, ["topic", "topic_hint", "category", "cluster"]) ?? "",
      publishedAt,
      likes: pickField(map, ["likes", "upvotes", "score", "reactions"]) ?? null,
      comments: pickField(map, ["comments", "replies", "num_comments"]) ?? null,
      shares: pickField(map, ["shares", "reposts", "retweets", "crossposts"]) ?? null,
      views: pickField(map, ["views", "impressions"]) ?? null,
      sourceUrl: pickField(map, ["source_url", "url", "link", "permalink"]) ?? "",
      collectedAt,
      origin: "imported",
      rawMetadata: { importedRow: rowNumber },
    });
  }

  return { records, errors, totalRows: matrix.length - 1 };
}

export const SAMPLE_CSV_TEMPLATE = [
  "platform,post_id,title,content,author,topic,published_at,likes,comments,shares,views,source_url",
  'reddit,csv_demo_101,"Local AI agent benchmark on laptop","Tested an offline local-first AI coding agent using quantized weights and sandboxed tool calls; latency dropped below 400ms per edit.",u/dev_bench,"Local-First AI Coding Agents",2026-12-12T10:15:00Z,312,64,28,,https://example.org/import/csv_demo_101',
  'youtube,csv_demo_102,"Sodium-ion cold weather battery pack test","Full winter charge-discharge test comparing a 10kWh sodium-ion home battery cabinet against LFP at -15C with no heater.",GridLabNotes,"Sodium-Ion Home Batteries",2026-12-13T16:40:00Z,890,142,75,28400,https://example.org/import/csv_demo_102',
  'community,csv_demo_103,"MCP server permission scoping checklist","Practical guide to pinning MCP server versions, restricting filesystem roots, and auditing outbound requests before granting workspace access.",sec_ops_digest,"MCP Server Security",2026-12-14T08:30:00Z,195,41,62,4200,https://example.org/import/csv_demo_103',
].join("\n");
