import { Component } from "react";
import * as Sentry from "@sentry/react";
import { Card, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { colors, space } from "../theme/tokens";

// The tokens, set on this page itself. It may be what is left when the theme
// failed to apply, so it doesn't count on the variables on <html>.
const tokens = () => Object.fromEntries(
  Object.entries(colors[document.documentElement.dataset.scheme] ?? colors.light).map(([name, value]) => [`--c-${name}`, value]),
);

// App-wide safety net. If a render throws anywhere below it, we show a calm
// page instead of a blank white page, and report the error to Sentry
// (a no-op without a DSN). Kept as a class because only class components can be
// error boundaries in React.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    try {
      // the component stack is what makes the report actionable
      Sentry.captureException(error, {
        contexts: { react: { componentStack: info?.componentStack } },
      });
    } catch {
      // Sentry unavailable — never let reporting break the fallback
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        className="ui"
        style={{
          ...tokens(), minHeight: "100dvh", boxSizing: "border-box", padding: space.screen, background: c("bg"),
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
      >
        <Card style={{ width: "100%", maxWidth: 384, boxSizing: "border-box", padding: space[9], textAlign: "center" }}>
          <h1 style={{ ...textStyle("heading"), color: c("ink"), margin: 0 }}>Something went wrong</h1>
          <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: `${space[5]}px 0 ${space[7]}px` }}>
            The page hit an unexpected error — reloading usually fixes it.
          </p>
          <Button label="Reload" onPress={() => window.location.reload()} />
        </Card>
      </div>
    );
  }
}

export default ErrorBoundary;
