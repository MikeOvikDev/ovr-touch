import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { initStorage } from "./storage";
import { runClientRetention } from "./pilot/clientRetention";

const rootEl = document.getElementById("root");

async function startApp(): Promise<void> {
  try {
    await initStorage();
    const created = Date.now();
    await runClientRetention({
      nowMs: created,
      clientMatchStartMs: created,
      hubMatchStartMs: null,
      signedAndSubmittedAtMs: null,
      signedPurgeSignal: false,
    });
  } catch {
    // IndexedDB kan vara blockerad; appen startar då från initialläge i minnet.
  }
  if (!rootEl) return;
  createRoot(rootEl).render(<App />);
}

void startApp();
