import { Button, IconButton } from '@mui/material';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import './SelectionBar.scss';

/**
 * Floating bar for bulk actions on selected rows. Rises above the phone tab bar when
 * something is selected, so the action is always under the thumb.
 */
export default function SelectionBar({ count, label, onClear, children }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          className="selection-bar"
          role="region"
          aria-label="Selection actions"
          initial={reduce ? false : { y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        >
          <IconButton size="small" aria-label="Clear selection" onClick={onClear} className="selection-bar__clear"><CloseRoundedIcon fontSize="small" /></IconButton>
          <span className="selection-bar__count num">{label ?? `${count} selected`}</span>
          <div className="selection-bar__actions">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SelectionAction(props) {
  return <Button variant="contained" className="selection-bar__action" {...props} />;
}
