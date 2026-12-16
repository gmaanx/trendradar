import type { DataOrigin, SourceQueryConfig } from "@/lib/types";

export interface RawSourceRecord {
  platform: string;
  postId: string;
  title?: string;
  content: string;
  author?: string;
  topicHint?: string;
  publishedAt: string | number | Date;
  likes?: number | string | null;
  comments?: number | string | null;
  shares?: number | string | null;
  views?: number | string | null;
  sourceUrl?: string;
  collectedAt?: string;
  origin: DataOrigin;
  replayBatch?: number;
  rawMetadata?: Record<string, unknown>;
}

export interface AdapterMetadata {
  id: string;
  name: string;
  origin: DataOrigin;
  supported: boolean;
  description: string;
  requiredEnvVars: string[];
}

export interface AdapterFetchResult {
  status: "success" | "partial" | "skipped" | "error" | "unsupported";
  records: RawSourceRecord[];
  message: string;
  rejectedCount?: number;
}

export interface SourceAdapter {
  meta: AdapterMetadata;
  isConfigured(): boolean;
  fetch(queries: SourceQueryConfig): Promise<AdapterFetchResult>;
}
