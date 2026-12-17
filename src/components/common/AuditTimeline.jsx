import { Typography } from '@mui/material';
import { useSettings } from '@/context/SettingsContext';
import './AuditTimeline.scss';

/** Compact change history for a single record. */
export default function AuditTimeline({ entries }) {
  const { formatDateTime } = useSettings();
  if (!entries?.length) return <Typography variant="body2" className="text-muted">No changes recorded.</Typography>;
  return (
    <ol className="audit-timeline">
      {entries.map((e) => (
        <li key={e.id} className="audit-timeline__item">
          <span className="audit-timeline__dot" aria-hidden />
          <div>
            <div className="audit-timeline__summary">{e.summary}</div>
            <div className="audit-timeline__meta">{e.userName} · {formatDateTime(e.at)}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
