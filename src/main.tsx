import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { initStorage } from "./storage";
import { runClientRetentionOnStartup } from "./pilot/clientRetention";

const rootEl = document.getElementById("root");

async function startApp(): Promise<void> {
  try {
    await initStorage();
    await runClientRetentionOnStartup(Date.now());
  } catch {
    // IndexedDB kan vara blockerad; appen startar då från initialläge i minnet.
  }
  if (!rootEl) return;
  createRoot(rootEl).render(<App />);
}

void startApp();
