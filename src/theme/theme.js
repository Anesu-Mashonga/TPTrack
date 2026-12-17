import { createTheme } from '@mui/material/styles';

// Palette rationale: a field/engineering business — calm petrol teal for trust and
// primary actions, industrial neutrals, and a safety-orange accent used sparingly
// for "today" markers and highlights. No gradients.
const light = {
  palette: {
    primary: { main: '#0E5A63', light: '#3D7E86', dark: '#0A4047', contrastText: '#FFFFFF' },
    secondary: { main: '#B84D14', contrastText: '#FFFFFF' },
    success: { main: '#2E7D4F', contrastText: '#FFFFFF' },
    warning: { main: '#A15C00', contrastText: '#FFFFFF' },
    error: { main: '#B3261E', contrastText: '#FFFFFF' },
    info: { main: '#2F6690', contrastText: '#FFFFFF' },
    background: { default: '#F4F5F3', paper: '#FFFFFF' },
    text: { primary: '#16202A', secondary: '#4F5D68' },
    divider: '#DDE2E0',
    tp: { subtle: '#EEF1EF', sidebar: '#FFFFFF', chart: '#0091A0' }, // chart series colour validated (dataviz checks) on #FFFFFF
  },
};

const dark = {
  palette: {
    primary: { main: '#5FB4BC', light: '#8ACDD3', dark: '#3E8E96', contrastText: '#06272B' },
    secondary: { main: '#F08A4B', contrastText: '#2A1204' },
    success: { main: '#5CC28A', contrastText: '#06210F' },
    warning: { main: '#E0A04A', contrastText: '#2A1A02' },
    error: { main: '#F2786E', contrastText: '#2B0704' },
    info: { main: '#7FB2DE', contrastText: '#071A2B' },
    background: { default: '#0E1316', paper: '#151B1F' },
    text: { primary: '#E3E9EC', secondary: '#9AA7AF' },
    divider: '#26313A',
    tp: { subtle: '#1B2328', sidebar: '#11171A', chart: '#1FA9B5' }, // validated on #151B1F
  },
};

const fontFamily = "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: { light, dark },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily,
    h1: { fontSize: '1.75rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h2: { fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h3: { fontSize: '1.25rem', fontWeight: 600 },
    h4: { fontSize: '1.125rem', fontWeight: 600 },
    h5: { fontSize: '1rem', fontWeight: 600 },
    h6: { fontSize: '0.9375rem', fontWeight: 600 },
    subtitle1: { fontWeight: 500 },
    subtitle2: { fontWeight: 600 },
    body2: { lineHeight: 1.55 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    overline: { fontWeight: 600, letterSpacing: '0.08em' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8, minHeight: 38 } },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { outlined: ({ theme: t }) => ({ borderColor: t.vars.palette.divider }) },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 12 } },
    },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiAutocomplete: { defaultProps: { size: 'small', fullWidth: true } },
    MuiFormControl: { defaultProps: { size: 'small' } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 12 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.0625rem', fontWeight: 600 } } },
    MuiTableCell: {
      styleOverrides: {
        head: ({ theme: t }) => ({
          fontWeight: 600,
          fontSize: '0.75rem',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: t.vars.palette.text.secondary,
          whiteSpace: 'nowrap',
        }),
        root: ({ theme: t }) => ({ borderColor: t.vars.palette.divider }),
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 500 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, minHeight: 44 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 44 } } },
    MuiListItemButton: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 8 } } },
  },
});
