import type { AdapterFetchResult, SourceAdapter } from "./types";

function createUnsupportedAdapter(config: {
  id: string;
  name: string;
  description: string;
  requiredEnvVars: string[];
  reason: string;
}): SourceAdapter {
  return {
    meta: {
      id: config.id,
      name: config.name,
      origin: "live",
      supported: false,
      description: config.description,
      requiredEnvVars: config.requiredEnvVars,
    },
    isConfigured: () => false,
    async fetch(): Promise<AdapterFetchResult> {
      return {
        status: "unsupported",
        records: [],
        message: config.reason,
      };
    },
  };
}

export const xAdapterStub = createUnsupportedAdapter({
  id: "x",
  name: "X (Twitter) API v2",
  description:
    "Interface stub only. Requires a paid X API v2 Basic/Pro tier for recent search endpoints.",
  requiredEnvVars: ["X_BEARER_TOKEN"],
  reason:
    "Unsupported in prototype: X API v2 recent search requires paid tier access. No records fetched or fabricated.",
});

export const tiktokAdapterStub = createUnsupportedAdapter({
  id: "tiktok",
  name: "TikTok Research API",
  description:
    "Interface stub only. Requires approved TikTok Research API or Display API partner credentials.",
  requiredEnvVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
  reason:
    "Unsupported in prototype: TikTok Research API requires approved institutional access. Use CSV import for authorized exports.",
  });

export const instagramAdapterStub = createUnsupportedAdapter({
  id: "instagram",
  name: "Instagram Graph API",
  description:
    "Interface stub only. Requires a Meta Business app review and linked Instagram Professional account.",
  requiredEnvVars: ["META_ACCESS_TOKEN"],
  reason:
    "Unsupported in prototype: Instagram Graph API hashtag search requires Meta Business review. Use CSV import for authorized exports.",
});

export const UNSUPPORTED_ADAPTERS: SourceAdapter[] = [
  xAdapterStub,
  tiktokAdapterStub,
  instagramAdapterStub,
];
