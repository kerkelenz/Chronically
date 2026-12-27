import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as Sentry from "@sentry/react";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { initScheme } from "./theme/scheme.js";

// Errors-only and env-gated — a silent no-op when VITE_SENTRY_DSN is absent,
// so local dev needs nothing. tracesSampleRate 0 = errors only, no perf data.
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  enabled: !!import.meta.env.VITE_SENTRY_DSN,
  tracesSampleRate: 0,
});

// the tokens as CSS variables, in the chosen scheme, before anything is drawn
initScheme();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </AuthProvider>
  </StrictMode>,
);
