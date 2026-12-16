import { Sparkles } from 'lucide-react';

export function Pg19Badge({ size = 'sm', className = '' }: { size?: 'xs' | 'sm'; className?: string }) {
  const sizing = size === 'xs' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/60 bg-emerald-500/15 font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 ${sizing} ${className}`}
    >
      <Sparkles className={size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3'} aria-hidden />
      PG 19 NEW
    </span>
  );
}
