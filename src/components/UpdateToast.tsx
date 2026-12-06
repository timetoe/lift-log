import { useRegisterSW } from 'virtual:pwa-register/react';

/** "Update available — reload" toast when a new service worker is waiting. */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Check for updates hourly while the app is open.
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  if (!needRefresh) return null;
  return (
    <div className="toast" role="status">
      <span>Update available</span>
      <button className="btn btn-primary btn-small" onClick={() => updateServiceWorker(true)}>
        Reload
      </button>
      <button className="btn-plain small" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
    </div>
  );
}
