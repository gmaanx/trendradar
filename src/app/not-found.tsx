import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">404</p>
      <h1 className="mt-2 text-lg font-semibold text-zinc-100">Page not found</h1>
      <p className="mt-1 max-w-sm text-xs text-zinc-500">
        The requested view or trend cluster does not exist in the current TrendRadar index.
      </p>
      <Link
        href="/"
        className="mt-4 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-surface-hover"
      >
        Return to Overview
      </Link>
    </div>
  );
}
