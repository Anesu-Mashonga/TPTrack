import { createTheme } from '@mui/material/styles';

/*
 * TPTrack visual language: "ink + hi-vis".
 * A near-black ink and cool neutrals carry the interface; one high-visibility lime,
 * taken from survey crews' vests and staff markings, marks the few things that matter
 * (the main action, the active tab, today). No gradients.
 *
 * Shape rule used everywhere: containers 20px, controls 12px, chips/pills/avatars round.
 *
 * Chart marks on the ink surface use tp.chart (#82AC12), validated with the dataviz
 * validator in dark mode against #15191F and #1B1F26 (lightness band + 3:1 contrast).
 */
const INK = '#14171C';
const LIME = '#C6F135';

const light = {
  palette: {
    primary: { main: INK, light: '#2B3038', dark: '#0A0C0F', contrastText: '#FFFFFF' },
    secondary: { main: LIME, light: '#D8F76E', dark: '#A9D119', contrastText: INK },
    success: { main: '#17803F', contrastText: '#FFFFFF' },
    warning: { main: '#B45309', contrastText: '#FFFFFF' },
    error: { main: '#C62828', contrastText: '#FFFFFF' },
    info: { main: '#2557C7', contrastText: '#FFFFFF' },
    background: { default: '#F2F3F5', paper: '#FFFFFF' },
    text: { primary: '#0F1216', secondary: '#59616C' },
    divider: '#E4E6EA',
    tp: {
      subtle: '#EEF0F3',
      segment: '#FFFFFF', // selected segment in a toggle group
      sidebar: '#F2F3F5',
      ink: INK, // hero surface, same in both modes so the brand moment is constant
      inkRaised: '#20252C',
      inkText: '#F4F6F8',
      inkMuted: '#9CA5B0',
      lime: LIME,
      chart: '#82AC12',
      chartPaper: '#5E7A0A', // same hue family, passes 3:1 on white (dataviz validator)
      pill: INK, // active navigation pill
      pillText: LIME,
      owed: '#B45309',
      shadow: '0 1px 2px rgba(20, 23, 28, 0.04), 0 4px 16px rgba(20, 23, 28, 0.05)',
    },
  },
};

const dark = {
  palette: {
    primary: { main: LIME, light: '#D8F76E', dark: '#A9D119', contrastText: INK },
    secondary: { main: LIME, light: '#D8F76E', dark: '#A9D119', contrastText: INK },
    success: { main: '#4CC97E', contrastText: '#062512' },
    warning: { main: '#F5A04A', contrastText: '#2A1602' },
    error: { main: '#F47A72', contrastText: '#2B0704' },
    info: { main: '#7EA6F5', contrastText: '#06173A' },
    background: { default: '#0C0E11', paper: '#15181D' },
    text: { primary: '#ECEFF3', secondary: '#9AA2AD' },
    divider: '#262B32',
    tp: {
      subtle: '#1C2026',
      segment: '#2E343D',
      sidebar: '#0C0E11',
      ink: '#1B1F26',
      inkRaised: '#252A32',
      inkText: '#F4F6F8',
      inkMuted: '#9CA5B0',
      lime: LIME,
      chart: '#82AC12',
      chartPaper: '#82AC12', // passes on #15181D
      pill: LIME,
      pillText: INK,
      owed: '#F5A04A',
      shadow: '0 1px 2px rgba(0, 0, 0, 0.3)',
    },
  },
};

const fontFamily = "'Geist Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: { light, dark },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily,
    fontSize: 14,
    h1: { fontSize: '1.75rem', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.15 },
    h2: { fontSize: '1.375rem', fontWeight: 650, letterSpacing: '-0.025em', lineHeight: 1.2 },
    h3: { fontSize: '1.125rem', fontWeight: 600, letterSpacing: '-0.015em' },
    h4: { fontSize: '1rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h5: { fontSize: '0.9375rem', fontWeight: 600 },
    h6: { fontSize: '0.9375rem', fontWeight: 600 },
    subtitle1: { fontWeight: 500 },
    subtitle2: { fontWeight: 600 },
    body1: { fontSize: '0.9375rem' },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    caption: { fontSize: '0.8125rem' },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: '-0.005em' },
    overline: { fontWeight: 600, letterSpacing: '0.06em' },
  },
  transitions: {
    easing: { easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 12,
          minHeight: 40,
          paddingInline: 16,
          transition: 'transform 120ms ease, background-color 150ms ease, border-color 150ms ease, color 150ms ease',
          '&:active': { transform: 'scale(0.97)' },
        },
        sizeSmall: { minHeight: 32, paddingInline: 12, borderRadius: 10 },
        sizeLarge: { minHeight: 48, fontSize: '0.9375rem' },
        outlined: ({ theme: t }) => ({ borderColor: t.vars.palette.divider, color: t.vars.palette.text.primary }),
        text: ({ theme: t }) => ({ color: t.vars.palette.text.primary }),
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: 12, transition: 'transform 120ms ease, background-color 150ms ease', '&:active': { transform: 'scale(0.92)' } },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        // No elevation overlay in dark mode: surfaces keep their exact token colour.
        root: { backgroundImage: 'none' },
        outlined: ({ theme: t }) => ({ borderColor: t.vars.palette.divider }),
        rounded: { borderRadius: 20 },
      },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 20 } },
    },
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme: t }) => ({ borderRadius: 16, border: `1px solid ${t.vars.palette.divider}`, boxShadow: t.vars.palette.tp.shadow }),
      },
    },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 42, borderRadius: 10, marginInline: 6 } } },
    MuiPopover: { styleOverrides: { paper: { borderRadius: 16 } } },
    MuiAutocomplete: {
      defaultProps: { size: 'small', fullWidth: true },
      styleOverrides: { paper: { borderRadius: 14 } },
    },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiFormControl: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 12,
          backgroundColor: t.vars.palette.background.paper,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: t.vars.palette.divider },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: t.vars.palette.text.secondary },
        }),
        input: { paddingBlock: 10 },
      },
    },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 24 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.125rem', fontWeight: 650, letterSpacing: '-0.015em' } } },
    MuiTableCell: {
      styleOverrides: {
        head: ({ theme: t }) => ({
          fontWeight: 500,
          fontSize: '0.8125rem',
          color: t.vars.palette.text.secondary,
          whiteSpace: 'nowrap',
          backgroundColor: t.vars.palette.background.paper,
        }),
        root: ({ theme: t }) => ({ borderColor: t.vars.palette.divider }),
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: ({ theme: t }) => ({ '&.MuiTableRow-hover:hover': { backgroundColor: t.vars.palette.tp.subtle } }),
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 500, borderRadius: 999 } } },
    MuiTooltip: {
      defaultProps: { arrow: false, enterDelay: 300 },
      styleOverrides: { tooltip: { borderRadius: 8, fontSize: '0.75rem', fontWeight: 500, padding: '6px 10px', backgroundColor: INK } },
    },
    MuiTab: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          textTransform: 'none',
          fontWeight: 600,
          minHeight: 36,
          minWidth: 0,
          padding: '6px 14px',
          borderRadius: 999,
          color: t.vars.palette.text.secondary,
          zIndex: 1,
          transition: 'color 200ms ease',
          '&.Mui-selected': { color: t.vars.palette.tp.pillText },
        }),
      },
    },
    MuiTabs: {
      // Segmented "pill" tabs: the indicator becomes the moving pill behind the label.
      styleOverrides: {
        root: { minHeight: 36 },
        flexContainer: { gap: 4 },
        indicator: ({ theme: t }) => ({ height: '100%', borderRadius: 999, backgroundColor: t.vars.palette.tp.pill, zIndex: 0 }),
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme: t }) => ({ backgroundColor: t.vars.palette.tp.subtle, borderRadius: 12, padding: 3, gap: 2 }),
        grouped: { border: '0 !important', borderRadius: '10px !important', margin: '0 !important' },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          textTransform: 'none',
          fontWeight: 600,
          paddingBlock: 4,
          paddingInline: 12,
          color: t.vars.palette.text.secondary,
          '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: t.vars.palette.tp.segment, color: t.vars.palette.text.primary, boxShadow: t.vars.palette.tp.shadow },
        }),
      },
    },
    MuiListItemButton: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 14 } } },
    MuiLinearProgress: { styleOverrides: { root: { borderRadius: 999 } } },
    MuiCheckbox: { defaultProps: { disableRipple: false } },
    MuiSkeleton: { defaultProps: { animation: 'wave' }, styleOverrides: { rounded: { borderRadius: 12 } } },
    MuiBackdrop: { styleOverrides: { root: { backgroundColor: 'rgba(10, 12, 15, 0.45)' } } },
    MuiDrawer: { styleOverrides: { paper: { backgroundImage: 'none' } } },
  },
});
