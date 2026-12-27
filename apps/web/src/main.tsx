import { createRoot } from "react-dom/client";
import { App, type UiState } from "./App.js";
import { host } from "./store.js";
import "./styles.css";

const start = (saved?: unknown) => createRoot(document.getElementById("root")!).render(<App saved={(saved ?? {}) as Partial<UiState>} />);
const hot = host()?.hot;
// When a new version of the app loads, put people back where they were.
if (hot?.ready) hot.ready(start);
else start(hot?.data);
