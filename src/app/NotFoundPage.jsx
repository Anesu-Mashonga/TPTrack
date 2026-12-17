import { Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import ExploreOffOutlinedIcon from '@mui/icons-material/ExploreOffOutlined';
import EmptyState from '@/components/common/EmptyState';

export default function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <EmptyState
      icon={ExploreOffOutlinedIcon}
      title="Page not found"
      message="The page you are looking for does not exist or has moved."
      action={<Button variant="contained" onClick={() => navigate('/')}>Go to dashboard</Button>}
    />
  );
}
