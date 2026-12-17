import { Typography } from '@mui/material';
import './SectionCard.scss';

export default function SectionCard({ title, subtitle, action, children, flush, className = '' }) {
  return (
    <section className={`section-card ${flush ? 'section-card--flush' : ''} ${className}`}>
      {(title || action) && (
        <header className="section-card__header">
          <div>
            {title && <Typography variant="h4" component="h2">{title}</Typography>}
            {subtitle && <Typography variant="body2" className="section-card__subtitle">{subtitle}</Typography>}
          </div>
          {action && <div className="section-card__action">{action}</div>}
        </header>
      )}
      <div className="section-card__body">{children}</div>
    </section>
  );
}
