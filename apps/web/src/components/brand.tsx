import Link from 'next/link';

import { cn } from '@/lib/utils';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="focus-ring inline-flex items-center gap-3 rounded-lg"
      aria-label="Jarvis Labs"
    >
      <span className="grid size-9 place-items-center rounded-xl border border-cyan-300/30 bg-cyan-300/10 font-[var(--font-display)] text-sm font-bold text-cyan-200">
        JL
      </span>
      <span
        className={cn(
          'font-[var(--font-display)] text-lg font-semibold tracking-tight',
          compact && 'hidden sm:block',
        )}
      >
        Jarvis Labs
      </span>
    </Link>
  );
}
