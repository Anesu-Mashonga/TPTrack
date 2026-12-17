import { CircularProgress } from '@mui/material';

export default function LoadingScreen({ label = 'Loading' }) {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }} role="status" aria-label={label}>
      <CircularProgress size={28} />
    </div>
  );
}
