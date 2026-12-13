import React from "react";
import ReactDOM from "react-dom/client";
import { syncPrefs } from "@/lib/prefs";
import { applyTheme } from "@/lib/theme";
import App from "./App";
import "./index.css";

// Desktop app: no browser context menu / text drag outside inputs.
document.addEventListener("contextmenu", (e) => {
  const el = e.target as HTMLElement | null;
  if (!el?.closest("input, textarea")) e.preventDefault();
});

const start = () =>
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
// Language and theme before the first paint, so nothing flashes; never wait long for them.
void Promise.race([syncPrefs(), new Promise((r) => setTimeout(r, 800))]).finally(() => {
  applyTheme();
  start();
});
