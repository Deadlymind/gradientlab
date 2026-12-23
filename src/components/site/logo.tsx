import Link from "next/link";
import { cn } from "@/lib/utils";

/** A gradient tile with a stop bar and two colour stops on it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <defs>
        <linearGradient id="logo-spectrum" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b2bff" />
          <stop offset=".55" stopColor="#00c2ff" />
          <stop offset="1" stopColor="#b6ff3c" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#logo-spectrum)" />
      <rect x="5.5" y="14.5" width="21" height="3" rx="1.5" fill="#fff" fillOpacity=".55" />
      <rect x="8" y="10" width="5" height="12" rx="2.5" fill="#fff" />
      <rect x="19" y="10" width="5" height="12" rx="2.5" fill="#10082e" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[17px] font-bold tracking-tight", className)}>
      <LogoMark />
      {/* In other languages the words in the header may break anywhere, but the name stays in one piece. */}
      <span className="whitespace-nowrap">
        Gradient<span className="text-brand">Lab</span>
      </span>
    </Link>
  );
}
