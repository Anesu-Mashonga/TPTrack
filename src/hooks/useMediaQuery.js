import { useMediaQuery as useMuiMediaQuery, useTheme } from '@mui/material';

export function useIsMobile() {
  const theme = useTheme();
  return useMuiMediaQuery(theme.breakpoints.down('md'));
}

export function useIsPhone() {
  const theme = useTheme();
  return useMuiMediaQuery(theme.breakpoints.down('sm'));
}
