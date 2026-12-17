import { IconButton, Tooltip, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { useNavigate } from 'react-router-dom';
import './PageHeader.scss';

export default function PageHeader({ title, subtitle, actions, backTo, eyebrow, meta }) {
  const navigate = useNavigate();
  return (
    <header className="page-header">
      <div className="page-header__main">
        {backTo && (
          <Tooltip title="Back">
            <IconButton aria-label="Back" onClick={() => navigate(backTo)} className="page-header__back" size="small">
              <ArrowBackRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        <div className="page-header__titles">
          {eyebrow && <div className="page-header__eyebrow">{eyebrow}</div>}
          <Typography variant="h1" component="h1" className="page-header__title">{title}</Typography>
          {subtitle && <Typography variant="body2" className="page-header__subtitle">{subtitle}</Typography>}
          {meta && <div className="page-header__meta">{meta}</div>}
        </div>
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
