import { ButtonBase, Skeleton } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import './StatCard.scss';

/**
 * Summary figure: the value is the hero, the label is quiet. Clickable when `onClick`
 * is given (drills into the underlying records). `tone="owed"` colours the value,
 * `tone="ink"` renders the card on the ink surface for the single most important figure.
 */
export default function StatCard({ label, value, hint, tone = 'default', onClick, loading }) {
  const content = (
    <>
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value num">{loading ? <Skeleton width="60%" /> : value}</span>
      {hint && <span className="stat-card__hint">{loading ? <Skeleton width="40%" /> : hint}</span>}
      {onClick && <ChevronRightRoundedIcon className="stat-card__go" fontSize="small" aria-hidden />}
    </>
  );
  const cls = `stat-card stat-card--${tone}${onClick ? ' stat-card--clickable' : ''}`;
  return onClick ? (
    <ButtonBase className={cls} onClick={onClick} focusRipple>{content}</ButtonBase>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export function StatGrid({ children, columns = 4 }) {
  return <div className={`stat-grid stat-grid--${columns}`}>{children}</div>;
}
