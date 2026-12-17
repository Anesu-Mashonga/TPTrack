/** Trig-point mark: a survey beacon triangle with a station dot. */
export default function BrandMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      <rect width="64" height="64" rx="14" fill="var(--mui-palette-primary-main)" />
      <path d="M32 13 L51 47 H13 Z" fill="none" stroke="var(--mui-palette-primary-contrastText)" strokeWidth="4.5" strokeLinejoin="round" />
      <circle cx="32" cy="35" r="4.5" fill="var(--mui-palette-secondary-main)" />
    </svg>
  );
}
