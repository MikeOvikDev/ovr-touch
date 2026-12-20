import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { getStorageNotice, initStorage } from "./storage";

const rootEl = document.getElementById("root");

function showStorageNotice(message: string): void {
  const existing = document.getElementById("ovr-storage-notice");
  if (existing) existing.remove();
  const banner = document.createElement("div");
  banner.id = "ovr-storage-notice";
  banner.setAttribute("role", "alert");
  banner.textContent = message;
  banner.style.cssText =
    "position:sticky;top:0;z-index:40;padding:10px 12px;background:#7a2e0e;color:#fff;font:600 14px/1.4 sans-serif;";
  document.body.prepend(banner);
}

async function startApp(): Promise<void> {
  try {
    await initStorage();
  } catch {
    // IndexedDB kan vara blockerad; appen startar då från initialläge i minnet.
  }
  const notice = getStorageNotice();
  if (notice) showStorageNotice(notice);
  if (!rootEl) return;
  createRoot(rootEl).render(<App />);
}

void startApp();
