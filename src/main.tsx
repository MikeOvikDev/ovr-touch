import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { initStorage } from "./storage";
import { runClientRetentionOnStartup } from "./pilot/clientRetention";
import { HubTestApp } from "./pilot/HubTestApp";
import { hubHealth } from "./pilot/hubSync";

const rootEl = document.getElementById("root");

async function startApp(): Promise<void> {
  try {
    await initStorage();
    await runClientRetentionOnStartup(Date.now());
  } catch {
    // IndexedDB kan vara blockerad; appen startar då från initialläge i minnet.
  }
  if (!rootEl) return;
  const hub = await hubHealth();
  createRoot(rootEl).render(hub ? <HubTestApp /> : <App />);
}

void startApp();
