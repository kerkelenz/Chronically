import { Component } from "react";
import { Appearance, Text, View, Pressable } from "react-native";
import * as Sentry from "@sentry/react-native";
import { colors, radius, size, space } from "../theme/tokens";
import { textStyle } from "../theme/useTheme";
import { ThemeSettingContext, resolveScheme } from "../theme/scheme";

// This screen may be what is left when the theme itself failed, so it reads the
// tokens directly and uses none of the kit's components. The setting comes from
// the context, whose default (match the device) holds without a provider.

// App-wide safety net. If a render throws anywhere below it, we show a calm
// screen instead of a crash, and report the error to Sentry (a no-op
// without a DSN). Class component because only class components can be error
// boundaries in React.
class ErrorBoundary extends Component {
  static contextType = ThemeSettingContext;

  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    try {
      Sentry.captureException(error);
    } catch {
      // Sentry unavailable — never let reporting break the fallback
    }
  }

  reset = () => this.setState({ hasError: false });

  render() {
    if (!this.state.hasError) return this.props.children;
    const c = colors[resolveScheme(this.context?.setting, Appearance.getColorScheme())];

    return (
      <View style={{ flex: 1, justifyContent: "center", padding: space.screen, backgroundColor: c.bg }}>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, padding: space[9], alignItems: "center", gap: space[5] }}>
          <Text accessibilityRole="header" style={[textStyle("heading"), { color: c.ink, textAlign: "center" }]}>
            Something went wrong
          </Text>
          <Text style={[textStyle("secondary"), { color: c.ink2, textAlign: "center" }]}>
            The app hit an unexpected error — trying again usually fixes it.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={this.reset}
            style={{
              minHeight: size.button, justifyContent: "center", paddingHorizontal: space[9], marginTop: space[2],
              borderRadius: radius.button, backgroundColor: c.accent,
            }}
          >
            <Text style={[textStyle("bodyStrong"), { color: c.onAccent }]}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

export default ErrorBoundary;
