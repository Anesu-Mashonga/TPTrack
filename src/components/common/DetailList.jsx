/** Definition list for read-only record details. items = [[label, value], ...] */
export default function DetailList({ items }) {
  return (
    <dl className="detail-list">
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} style={{ display: 'contents' }}>
          <dt>{label}</dt>
          <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
        </div>
      ))}
    </dl>
  );
}
