import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { initBackgroundSyncBridge } from "./services/backgroundSync.ts";
import "./index.css";

registerSW({ immediate: true });

if (import.meta.env.DEV && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .getRegistration("/")
      .then((existing) => {
        const scriptUrl =
          existing?.active?.scriptURL ||
          existing?.waiting?.scriptURL ||
          existing?.installing?.scriptURL ||
          "";
        if (!existing || scriptUrl.includes("dev-sw")) {
          return navigator.serviceWorker.register("/sw.js", { scope: "/" });
        }
        return existing;
      })
      .catch(() => {
        // Fallback IndexedDB sync still operates cleanly if SW registration is blocked
      });
  });
}

initBackgroundSyncBridge();

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
