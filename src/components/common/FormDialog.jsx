import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useIsPhone } from '@/hooks/useMediaQuery';
import './FormDialog.scss';

/**
 * Responsive form dialog: full screen on phones, sticky actions, Enter submits.
 * Pass `onSubmit` to wrap content in a <form>.
 */
export default function FormDialog({
  open, onClose, title, subtitle, children, onSubmit, submitLabel = 'Save', pending, maxWidth = 'sm',
  secondaryAction, extraActions, submitDisabled, hideActions,
}) {
  const phone = useIsPhone();
  const handleClose = (_, reason) => {
    if (pending) return;
    if (reason === 'backdropClick') return; // avoid losing typed data by accident
    onClose();
  };
  const body = (
    <>
      <DialogTitle className="form-dialog__title">
        <span>
          {title}
          {subtitle && <span className="form-dialog__subtitle">{subtitle}</span>}
        </span>
        <IconButton aria-label="Close" onClick={onClose} disabled={pending} size="small"><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      {pending && <LinearProgress className="form-dialog__progress" />}
      <DialogContent dividers className="form-dialog__content">{children}</DialogContent>
      {!hideActions && (
        <DialogActions className="form-dialog__actions">
          {extraActions && <div className="form-dialog__extra">{extraActions}</div>}
          <Button onClick={onClose} color="inherit" disabled={pending}>Cancel</Button>
          {secondaryAction}
          {onSubmit && (
            <Button type="submit" variant="contained" disabled={pending || submitDisabled}>
              {submitLabel}
            </Button>
          )}
        </DialogActions>
      )}
    </>
  );
  return (
    <Dialog open={open} onClose={handleClose} fullScreen={phone} fullWidth maxWidth={maxWidth} className="form-dialog">
      {onSubmit ? (
        <form
          noValidate
          className="form-dialog__form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(e);
          }}
        >
          {body}
        </form>
      ) : body}
    </Dialog>
  );
}
