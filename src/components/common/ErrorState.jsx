import { Alert, Button } from '@mui/material';

export default function ErrorState({ error, onRetry, title = 'Could not load this information' }) {
  return (
    <Alert
      severity="error"
      action={onRetry ? <Button color="inherit" size="small" onClick={onRetry}>Retry</Button> : undefined}
      sx={{ my: 2 }}
    >
      <strong>{title}.</strong> {error?.message}
    </Alert>
  );
}
