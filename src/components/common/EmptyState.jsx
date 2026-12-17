import { Typography } from '@mui/material';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import './EmptyState.scss';

export default function EmptyState({ icon: Icon = InboxOutlinedIcon, title, message, action, compact }) {
  return (
    <div className={`empty-state${compact ? ' empty-state--compact' : ''}`} role="status">
      <span className="empty-state__icon"><Icon fontSize={compact ? 'small' : 'medium'} /></span>
      <Typography variant="subtitle2" component="p" className="empty-state__title">{title}</Typography>
      {message && <Typography variant="body2" className="empty-state__message">{message}</Typography>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}
