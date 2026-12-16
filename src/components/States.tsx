"use client";

import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

export function LoadingPanel({
  rows = 4,
  label = "Loading analytics...",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div
      className="space-y-3 rounded-md border border-line bg-surface p-4"
      role="status"
      aria-label={label}
    >
      <div className="h-4 w-40 animate-pulse rounded bg-zinc-800" />
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-9 w-full animate-pulse rounded bg-zinc-900/90"
          style={{ opacity: 1 - i * 0.12 }}
        />
      ))}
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-950/60 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-900/60"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Retry
        </button>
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
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line-strong bg-surface/50 px-6 py-12 text-center">
      <Inbox className="mb-2.5 h-6 w-6 text-zinc-600" aria-hidden="true" />
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <p className="mt-1 max-w-md text-xs text-zinc-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
