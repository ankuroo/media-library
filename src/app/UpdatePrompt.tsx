import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

const HOUR = 60 * 60 * 1000;

/** Shows a quiet bar when a new version has been downloaded. Nothing reloads by itself. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Check for a new version now and then while the app is open.
      window.setInterval(() => {
        if (navigator.onLine && document.visibilityState === "visible") void reg.update();
      }, HOUR);
    },
  });

  useEffect(() => {
    if (needRefresh) document.body.classList.add("has-update");
    return () => document.body.classList.remove("has-update");
  }, [needRefresh]);

  if (!needRefresh) return null;
  return (
    <div className="toast update" role="status">
      <span>A new version is ready.</span>
      <button type="button" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
      <button type="button" onClick={() => void updateServiceWorker(true)}>
        Update
      </button>
    </div>
  );
}
