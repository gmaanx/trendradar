import Link from "next/link";

export function Brand() {
  return (
    <Link
      aria-label="TrendRadar home"
      href="/"
      className="inline-flex items-center gap-2 text-[20px] font-semibold tracking-[-.035em]"
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" width="32" height="32">
        <g stroke="#70dfc2" strokeWidth="3.1" strokeLinecap="round">
          <path d="M29 14a13.2 13.2 0 1 1-11-11" />
          <path d="M23.3 15.5a7.4 7.4 0 1 1-6.8-6.9" />
          <path d="m16 16 12-12" />
        </g>
        <circle cx="16" cy="16" r="2.65" fill="#70dfc2" />
      </svg>
      TrendRadar
    </Link>
  );
}
