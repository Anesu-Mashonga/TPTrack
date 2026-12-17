import { ButtonBase, Skeleton } from '@mui/material';
import './StatCard.scss';

/** Summary figure. Clickable when `onClick` is given (drills into the underlying records). */
export default function StatCard({ label, value, hint, icon: Icon, tone = 'default', onClick, loading }) {
  const content = (
    <>
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        {Icon && <Icon className="stat-card__icon" fontSize="small" aria-hidden />}
      </div>
      <div className="stat-card__value num">
        {loading ? <Skeleton width="60%" /> : value}
      </div>
      {hint && <div className="stat-card__hint">{loading ? <Skeleton width="40%" /> : hint}</div>}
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
