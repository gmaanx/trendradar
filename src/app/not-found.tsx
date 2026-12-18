import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-xs text-ink-muted">404</p>
      <h1 className="mt-2 text-lg font-medium text-ink">Page not found</h1>
      <p className="mt-1 max-w-sm text-xs text-ink-muted">
        The requested view or trend cluster does not exist in the current TrendRadar index.
      </p>
      <Link
        href="/overview"
        className="mt-4 inline-flex h-8 items-center rounded-[8px] border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-muted-fill"
      >
        Return to overview
      </Link>
    </div>
  );
}
