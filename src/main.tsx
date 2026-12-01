import "@fontsource-variable/inter";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Keyboard } from "./Keyboard";
import { ToastProvider } from "./ui";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <ToastProvider>
    <App />
    <Keyboard />
  </ToastProvider>,
);
