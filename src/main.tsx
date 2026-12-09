import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme/fonts";
import "./theme/tokens.css";
import "./theme/base.css";
import "./app/shell.css";
import App from "./App.tsx";
import { repo } from "./data";
import { requestPersistence } from "./app/storage";

void requestPersistence();

if (import.meta.env.DEV) {
  // Development only: the real app starts empty.
  void import("./data/seed").then(({ seedIfEmpty }) => seedIfEmpty(repo));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
