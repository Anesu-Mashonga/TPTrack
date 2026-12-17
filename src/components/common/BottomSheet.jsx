import { Drawer } from '@mui/material';
import './BottomSheet.scss';

/**
 * Phone-native sheet that rises from the bottom edge (thumb zone). Tapping the scrim or
 * pressing Escape closes it. Content scrolls inside when tall.
 */
export default function BottomSheet({ open, onClose, title, children, footer, className = '' }) {
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { className: `bottom-sheet ${className}`, role: 'dialog', 'aria-label': title } }}
    >
      <div className="bottom-sheet__handle" aria-hidden />
      {title && <h2 className="bottom-sheet__title">{title}</h2>}
      <div className="bottom-sheet__body">{children}</div>
      {footer && <div className="bottom-sheet__footer">{footer}</div>}
    </Drawer>
  );
}
