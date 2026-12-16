import { describe, expect, it } from "vitest";
import { parseCsvRecords, SAMPLE_CSV_TEMPLATE } from "@/lib/collectors/csv";
import {
  computeEngagementScore,
  normalizeRecord,
} from "@/lib/collectors/normalize";

describe("normalization", () => {
  it("normalizes fields, strips HTML, keeps missing metrics null, and computes engagement", () => {
    const { post, error } = normalizeRecord({
      platform: "YouTube",
      postId: "vid_123",
      title: "<b>Sodium-Ion</b> &amp; LFP Test",
      content: "Cold weather test results &quot;verified&quot;.\n\tGreat discharge curve.",
      author: "GridLab",
      topicHint: "Sodium-Ion Home Batteries",
      publishedAt: "2026-12-10T12:00:00Z",
      likes: "1,250",
      comments: 40,
      shares: "",
      views: "15000",
      sourceUrl: "https://www.youtube.com/watch?v=vid_123",
      origin: "live",
    });

    expect(error).toBeUndefined();
    expect(post).not.toBeNull();
    expect(post!.platform).toBe("youtube");
    expect(post!.dedupKey).toBe("youtube:vid_123");
    expect(post!.title).toBe("Sodium-Ion & LFP Test");
    expect(post!.content).toBe('Cold weather test results "verified". Great discharge curve.');
    expect(post!.metrics).toEqual({
      likes: 1250,
      comments: 40,
      shares: null,
      views: 15000,
    });
    expect(post!.engagementScore).toBe(computeEngagementScore(post!.metrics));
    expect(post!.engagementScore).toBe(1250 + 40 * 3 + 15000 * 0.02);
    expect(post!.origin).toBe("live");
  });

  it("rejects empty text/title and invalid timestamps", () => {
    const empty = normalizeRecord({
      platform: "reddit",
      postId: "x1",
      content: "   ",
      publishedAt: "2026-12-10T00:00:00Z",
      origin: "imported",
    });
    expect(empty.post).toBeNull();
    expect(empty.error).toMatch(/Missing/i);

    const badDate = normalizeRecord({
      platform: "reddit",
      postId: "x2",
      content: "Valid text",
      publishedAt: "not-a-date",
      origin: "imported",
    });
    expect(badDate.post).toBeNull();
    expect(badDate.error).toMatch(/timestamp/i);
  });

  it("drops unsafe non-http URLs and negative/NaN metrics", () => {
    const { post } = normalizeRecord({
      platform: "reddit",
      postId: "safe_1",
      content: "Security check",
      publishedAt: 1765324800,
      likes: -10,
      comments: "N/A",
      shares: Number.NaN,
      views: "abc",
      sourceUrl: "javascript:alert(1)",
      origin: "imported",
    });

    expect(post).not.toBeNull();
    expect(post!.sourceUrl).toBe("");
    expect(post!.metrics).toEqual({
      likes: null,
      comments: null,
      shares: null,
      views: null,
    });
    expect(post!.engagementScore).toBe(0);
    expect(post!.publishedAt).toMatch(/^2025-12-10/);
  });

  it("produces identical contentHash for duplicate reposts on the same platform and day", () => {
    const a = normalizeRecord({
      platform: "reddit",
      postId: "id_a",
      title: "MCP Security Guide!",
      content: "Pin server versions before granting workspace access.",
      publishedAt: "2026-12-12T08:00:00Z",
      origin: "imported",
    }).post!;
    const b = normalizeRecord({
      platform: "reddit",
      postId: "id_b",
      title: "mcp security guide",
      content: "Pin server versions before granting workspace access",
      publishedAt: "2026-12-12T22:15:00Z",
      origin: "imported",
    }).post!;

    expect(a.dedupKey).not.toBe(b.dedupKey);
    expect(a.contentHash).toBe(b.contentHash);
  });
});

describe("CSV parser", () => {
  it("parses the bundled sample CSV template cleanly", () => {
    const parsed = parseCsvRecords(SAMPLE_CSV_TEMPLATE);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.records).toHaveLength(3);
    expect(parsed.records[0].origin).toBe("imported");
    expect(parsed.records[0].platform).toBe("reddit");
    expect(parsed.records[0].topicHint).toBe("Local-First AI Coding Agents");
    expect(parsed.records[0].views).toBeNull();
  });

  it("handles quoted commas, escaped quotes, CRLF, and reports malformed rows", () => {
    const csv = [
      "source,id,headline,text,date,upvotes",
      'Reddit,r1,"Hello, ""World""","Line with, comma, inside",2026-12-11,42',
      "YouTube,y1,,,2026-12-11,10",
      "YouTube,y2,Missing date,Has body text,,15",
    ].join("\r\n");

    const parsed = parseCsvRecords(csv);
    expect(parsed.totalRows).toBe(3);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].title).toBe('Hello, "World"');
    expect(parsed.records[0].content).toBe("Line with, comma, inside");
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.errors[0].row).toBe(3);
    expect(parsed.errors[1].row).toBe(4);
  });
});
