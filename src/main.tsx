import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme/fonts";
import "./theme/tokens.css";
import "./theme/base.css";
import "./app/shell.css";
import App from "./App.tsx";
import { repo } from "./data";
import { requestPersistence } from "./app/storage";
import { backfillReadingDays } from "./app/actions";

void requestPersistence();

// Development only: the real app starts empty.
const seeded = import.meta.env.DEV ? import("./data/seed").then(({ seedIfEmpty }) => seedIfEmpty(repo)) : Promise.resolve();
void seeded.then(backfillReadingDays);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
