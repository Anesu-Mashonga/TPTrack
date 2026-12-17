/** Trig-point mark: a survey beacon triangle with a hi-vis station dot on an ink tile. */
export default function BrandMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      <rect width="64" height="64" rx="16" fill="#14171C" />
      <path d="M32 14 L50 46 H14 Z" fill="none" stroke="#F4F6F8" strokeWidth="4.5" strokeLinejoin="round" />
      <circle cx="32" cy="35" r="5" fill="#C6F135" />
    </svg>
  );
}
