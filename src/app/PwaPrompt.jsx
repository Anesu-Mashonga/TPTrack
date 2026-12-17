import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useNotify } from '@/context/NotifyContext';

/** Tells the user when the app can work offline, and when an update is ready. */
export default function PwaPrompt() {
  const notify = useNotify();
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (offlineReady) {
      notify.info('TPTrack is ready to work offline');
      setOfflineReady(false);
    }
  }, [offlineReady, notify, setOfflineReady]);

  useEffect(() => {
    if (needRefresh) {
      notify.info('A new version is available', { actionLabel: 'Update', onAction: () => updateServiceWorker(true) });
      setNeedRefresh(false);
    }
  }, [needRefresh, notify, setNeedRefresh, updateServiceWorker]);

  return null;
}
