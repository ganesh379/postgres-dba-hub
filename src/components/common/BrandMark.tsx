import { useId } from 'react';

/** Postgres Pilot mark: a database cylinder with a navigation heading arrow. Mirrors public/favicon.svg. */
export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const tile = `bm-tile-${uid}`;
  const body = `bm-body-${uid}`;
  const clip = `bm-clip-${uid}`;
  const cylinder = 'M10 17a18 6.5 0 0 1 36 0v29a18 6.5 0 0 1-36 0z';
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#131B2E" />
          <stop offset="1" stopColor="#0B0F19" />
        </linearGradient>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22D3EE" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
        <clipPath id={clip}>
          <path d={cylinder} />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${tile})`} />
      <rect x="1" y="1" width="62" height="62" rx="14" fill="none" stroke="#10B981" strokeOpacity=".35" strokeWidth="2" />
      <path d={cylinder} fill={`url(#${body})`} />
      <ellipse cx="28" cy="17" rx="18" ry="6.5" fill="#A5F3FC" />
      <ellipse cx="28" cy="17" rx="11" ry="3.4" fill="#22D3EE" fillOpacity=".55" />
      <path
        d="M10 27.5a18 6.5 0 0 0 36 0M10 37.5a18 6.5 0 0 0 36 0"
        fill="none"
        stroke="#0B0F19"
        strokeWidth="2.6"
        strokeOpacity=".55"
        clipPath={`url(#${clip})`}
      />
      <path
        d="M54.2 33.8 45 57.1 42.2 45.8 30.9 43z"
        fill="#F8FAFC"
        stroke="#0B0F19"
        strokeWidth="3.2"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}
