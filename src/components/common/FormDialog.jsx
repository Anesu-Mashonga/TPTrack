import { forwardRef } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Slide,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useIsPhone } from '@/hooks/useMediaQuery';
import './FormDialog.scss';

const SlideUp = forwardRef(function SlideUp(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

/**
 * Responsive form dialog: a full-height sheet that slides up on phones with the actions
 * pinned in the thumb zone; a centred dialog on larger screens. Enter submits.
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
        <span className="form-dialog__heading">
          {title}
          {subtitle && <span className="form-dialog__subtitle">{subtitle}</span>}
        </span>
        <IconButton aria-label="Close" onClick={onClose} disabled={pending} className="form-dialog__close"><CloseRoundedIcon fontSize="small" /></IconButton>
      </DialogTitle>
      {pending && <LinearProgress className="form-dialog__progress" color="secondary" />}
      <DialogContent className="form-dialog__content">{children}</DialogContent>
      {!hideActions && (
        <DialogActions className="form-dialog__actions">
          {extraActions && <div className="form-dialog__extra">{extraActions}</div>}
          {!phone && <Button onClick={onClose} disabled={pending}>Cancel</Button>}
          {secondaryAction}
          {onSubmit && (
            <Button type="submit" variant="contained" disabled={pending || submitDisabled} className="form-dialog__submit">
              {submitLabel}
            </Button>
          )}
        </DialogActions>
      )}
    </>
  );
  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={phone}
      fullWidth
      maxWidth={maxWidth}
      className={`form-dialog${phone ? ' form-dialog--phone' : ''}`}
      slots={phone ? { transition: SlideUp } : undefined}
    >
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
