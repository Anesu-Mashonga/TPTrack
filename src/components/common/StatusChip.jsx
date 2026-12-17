import './StatusChip.scss';

const MAP = {
  draft: ['Draft', 'warning'],
  approved: ['Approved', 'success'],
  voided: ['Voided', 'neutral'],
  completed: ['Completed', 'success'],
  active: ['Active', 'success'],
  inactive: ['Inactive', 'neutral'],
  archived: ['Archived', 'neutral'],
  unpaid: ['Unpaid', 'warning'],
  partial: ['Part-paid', 'info'],
  paid: ['Paid', 'success'],
  released: ['Released', 'neutral'],
  admin: ['Administrator', 'info'],
  viewer: ['Read-only', 'neutral'],
};

/** Status pill: colour + text label (colour is never the only signal). */
export default function StatusChip({ status, label, tone }) {
  if (!status && !label) return null;
  const [defaultLabel, defaultTone] = MAP[status] || [status, 'neutral'];
  const projectCompleted = status === 'completed' && tone === 'project';
  return (
    <span className={`status-chip status-chip--${projectCompleted ? 'info' : tone && tone !== 'project' ? tone : defaultTone}${status === 'voided' ? ' status-chip--struck' : ''}`}>
      <span className="status-chip__dot" aria-hidden />
      {label || defaultLabel}
    </span>
  );
}
