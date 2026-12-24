const INTERVAL_MS = 30 * 60 * 1000;

/**
 * Checks for a new service worker whenever the app becomes visible and every 30 minutes while visible,
 * so a suspended Home Screen app picks up a deploy. With registerType 'autoUpdate' the page reloads itself
 * once the new worker takes control.
 */
export function watchForUpdates(registration: ServiceWorkerRegistration | undefined): void {
  if (!registration || typeof document === 'undefined') return;
  let checking = false;
  const check = async () => {
    if (checking || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      await registration.update();
    } catch {
      /* offline or transient failure */
    } finally {
      checking = false;
    }
  };
  document.addEventListener('visibilitychange', () => void check());
  setInterval(() => void check(), INTERVAL_MS);
}
