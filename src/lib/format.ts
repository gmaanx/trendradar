const MINUS = "\u2212";

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value < 0 ? MINUS : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0%";
  const rounded = Math.round(value);
  if (rounded === 0) return "0%";
  return `${rounded > 0 ? "+" : MINUS}${Math.abs(rounded)}%`;
}

export function formatSignedPts(value: number): string {
  if (!Number.isFinite(value)) return "0 pts";
  const rounded = Math.round(value);
  if (rounded === 0) return "0 pts";
  return `${rounded > 0 ? "+" : MINUS}${Math.abs(rounded)} pts`;
}

export function formatScore(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  return value.toFixed(1);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateTimeUtc(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

export function formatTimeShortUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min}`;
}

export function platformLabel(platform: string): string {
  switch (platform.toLowerCase()) {
    case "youtube":
      return "YouTube";
    case "reddit":
      return "Reddit";
    case "community":
      return "Community";
    case "csv":
      return "CSV";
    case "x":
      return "X";
    case "tiktok":
      return "TikTok";
    case "instagram":
      return "Instagram";
    default:
      return platform.charAt(0).toUpperCase() + platform.slice(1);
  }
}

export function originLabel(origin: "live" | "imported" | "simulated"): string {
  switch (origin) {
    case "live":
      return "Live";
    case "imported":
      return "Imported";
    case "simulated":
      return "Simulated";
  }
}

export function rangeToDays(range: string | null | undefined): number {
  switch (range) {
    case "7d":
      return 7;
    case "14d":
      return 14;
    case "30d":
      return 30;
    case "36d":
    case "all":
      return 39;
    default:
      return 30;
  }
}
