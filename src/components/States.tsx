"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/arc/button/button";

export function LoadingRows({
  rows = 5,
  label = "Loading data",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className="space-y-3 py-4" role="status" aria-label={label}>
      <div className="tr-skeleton h-4 w-44" />
      <div className="space-y-2 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="tr-skeleton h-9 w-full"
            style={{ opacity: Math.max(0.35, 1 - i * 0.11) }}
          />
        ))}
      </div>
    </div>
  );
}

export function LoadingPanel({
  rows = 4,
  label = "Loading panel",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div
      className="border-t border-line py-4"
      role="status"
      aria-label={label}
    >
      <div className="tr-skeleton mb-3 h-4 w-36" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="tr-skeleton h-8 w-full" />
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-danger/35 bg-danger/10 px-4 py-3 text-xs text-ink"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-danger" strokeWidth={1.6} aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-line px-6 py-12 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
