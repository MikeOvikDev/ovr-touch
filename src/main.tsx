import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { initStorage } from "./storage";

const rootEl = document.getElementById("root");

async function startApp(): Promise<void> {
  try {
    await initStorage();
  } catch {
    // IndexedDB kan vara blockerad; appen startar då från initialläge i minnet.
  }
  if (!rootEl) return;
  createRoot(rootEl).render(<App />);
}

void startApp();
