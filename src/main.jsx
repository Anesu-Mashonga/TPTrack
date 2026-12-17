import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import { theme } from '@/theme/theme';
import { initDb } from '@/api';
import { AuthProvider } from '@/context/AuthContext';
import { SettingsProvider } from '@/context/SettingsContext';
import { NotifyProvider } from '@/context/NotifyContext';
import { ConfirmProvider } from '@/context/ConfirmContext';
import App from '@/app/App';
import '@/styles/global.scss';

const root = createRoot(document.getElementById('root'));

initDb()
  .then(() => {
    root.render(
      <StrictMode>
        <ThemeProvider theme={theme} defaultMode="system" disableTransitionOnChange>
          <CssBaseline enableColorScheme />
          <NotifyProvider>
            <ConfirmProvider>
              <AuthProvider>
                <SettingsProvider>
                  <App />
                </SettingsProvider>
              </AuthProvider>
            </ConfirmProvider>
          </NotifyProvider>
        </ThemeProvider>
      </StrictMode>,
    );
  })
  .catch((err) => {
    root.render(<p style={{ padding: 24, fontFamily: 'sans-serif' }}>Could not start TPTrack: {err.message}</p>);
  });
