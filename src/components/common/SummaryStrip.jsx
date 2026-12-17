import './SummaryStrip.scss';

/** A quiet row of figures for the current list (scrolls sideways on phones, never wraps into a block). */
export default function SummaryStrip({ items, ariaLabel = 'Summary' }) {
  return (
    <dl className="summary-strip" aria-label={ariaLabel}>
      {items.filter(Boolean).map((it) => (
        <div key={it.label} className={`summary-strip__item${it.tone ? ` summary-strip__item--${it.tone}` : ''}`}>
          <dt>{it.label}</dt>
          <dd className="num">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
