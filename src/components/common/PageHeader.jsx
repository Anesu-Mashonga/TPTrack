import { IconButton, Tooltip, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { useNavigate } from 'react-router-dom';
import './PageHeader.scss';

/**
 * Page title block. The subtitle is a quiet single line and is hidden on phones unless
 * `keepSubtitle` is set, so the first screen on mobile is content rather than explanation.
 */
export default function PageHeader({ title, subtitle, actions, backTo, eyebrow, meta, keepSubtitle, leading }) {
  const navigate = useNavigate();
  return (
    <header className="page-header">
      <div className="page-header__main">
        {backTo && (
          <Tooltip title="Back">
            <IconButton aria-label="Back" onClick={() => navigate(backTo)} className="page-header__back">
              <ArrowBackRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {leading}
        <div className="page-header__titles">
          {eyebrow && <div className="page-header__eyebrow">{eyebrow}</div>}
          <Typography variant="h1" component="h1" className="page-header__title">{title}</Typography>
          {subtitle && <Typography variant="body2" className={`page-header__subtitle${keepSubtitle ? '' : ' page-header__subtitle--desktop'}`}>{subtitle}</Typography>}
          {meta && <div className="page-header__meta">{meta}</div>}
        </div>
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
