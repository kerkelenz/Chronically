import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import LandingScreen from "../app/(auth)/landing";
import LoginScreen from "../app/(auth)/login";
import RegisterScreen from "../app/(auth)/register";
import ForgotPasswordScreen from "../app/(auth)/forgot-password";

const mockAuth = { signIn: jest.fn(), signUp: jest.fn() };
const mockResend = jest.fn();
jest.mock("../lib/api", () => ({
  __esModule: true,
  default: { post: jest.fn(async () => ({ data: {} })) },
  resendVerification: (...args) => mockResend(...args),
}));
// the names the real context exports, so the forms are really exercised
jest.mock("../context/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("../lib/openLink", () => ({ openLink: jest.fn() }));
// decoration with animation or images; not what these tests are about
jest.mock("../components/FloatingPetals", () => () => null);
jest.mock("../components/BrandWordmark", () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.signIn = jest.fn();
  mockAuth.signUp = jest.fn();
});

describe("every field announces its name", () => {
  it.each([
    ["login", ["Email", "Password"], LoginScreen],
    ["register", ["Username", "Email", "Password", "Confirm password"], RegisterScreen],
    ["forgot password", ["Email"], ForgotPasswordScreen],
  ])("%s", (_, names, Screen) => {
    render(<Screen />);
    for (const name of names) {
      // the label TalkBack and VoiceOver read, not the placeholder
      expect(screen.getByLabelText(name)).toBeTruthy();
    }
  });
});

describe("text links are announced as links, are big enough to hit, and go somewhere", () => {
  it.each([
    ["login", "Forgot password?", "push", "/(auth)/forgot-password", LoginScreen],
    ["login", "Create account", "push", "/(auth)/register", LoginScreen],
    ["register", "Already have an account? Log in", "replace", "/(auth)/login", RegisterScreen],
    ["forgot password", "Back to log in", "back", undefined, ForgotPasswordScreen],
  ])("%s: “%s”", (_, text, method, target, Screen) => {
    render(<Screen />);
    // the role makes TalkBack/VoiceOver say "link"; without it, just the words
    const link = screen.getByRole("link", { name: text });
    // 14px text is about 20pt tall: the slop has to make up the rest of 44pt
    const slop = link.props.hitSlop || {};
    expect(20 + (slop.top || 0) + (slop.bottom || 0)).toBeGreaterThanOrEqual(44);

    fireEvent.press(link);
    if (target) expect(router[method]).toHaveBeenCalledWith(target);
    else expect(router[method]).toHaveBeenCalled();
  });
});

describe("no panels: content sits directly on the gradient", () => {
  const PANEL = /52,\s*38,\s*86/; // the old panel's colour at any opacity
  const drawn = () => JSON.stringify(screen.toJSON());
  const look = (node) => StyleSheet.flatten(node.props.style);

  it.each([
    ["landing", LandingScreen], ["login", LoginScreen], ["register", RegisterScreen], ["forgot password", ForgotPasswordScreen],
  ])("%s", (_, Screen) => {
    render(<Screen />);
    expect(drawn()).toContain('"color":"#FFFFFF"');
    expect(drawn()).not.toMatch(PANEL);
  });

  it("a failed log in still shows its message, with nothing drawn behind it", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    mockAuth.signIn.mockRejectedValue(new Error("Invalid credentials"));
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByLabelText("Email"), "a@b.co");
    fireEvent.changeText(screen.getByLabelText("Password"), "x");
    fireEvent.press(screen.getByText("Log in"));
    const message = await screen.findByText("Invalid credentials", {}, { timeout: 10000 });
    expect(look(message)).toMatchObject({ color: "#FFFFFF" });
    // read out when it appears, and marked by a glyph only sighted people get
    expect(message.props.accessibilityRole).toBe("alert");
    expect(message.props.accessibilityLiveRegion).toBe("polite"); // Android
    expect(announce).toHaveBeenCalledWith("Invalid credentials"); // iOS
    expect(screen.queryByTestId("warning-glyph")).toBeNull(); // hidden from assistive tech
    expect(screen.getByTestId("warning-glyph", { includeHiddenElements: true })).toBeTruthy();
    for (let node = message; node; node = node.parent) {
      if (node.props.colors) break; // the gradient itself
      expect(look(node)?.backgroundColor).toBeUndefined();
    }
    expect(drawn()).not.toMatch(PANEL);
  });

  it("the sent screens have none either", async () => {
    mockAuth.signUp.mockResolvedValue({});
    const first = render(<RegisterScreen />);
    for (const name of ["Username", "Email", "Password", "Confirm password"]) fireEvent.changeText(screen.getByLabelText(name), "12345678");
    fireEvent.press(screen.getByText("Create Account"));
    await screen.findByText("Almost there!", {}, { timeout: 10000 });
    expect(drawn()).not.toMatch(PANEL);
    first.unmount();

    render(<ForgotPasswordScreen />);
    fireEvent.changeText(screen.getByLabelText("Email"), "a@b.co");
    fireEvent.press(screen.getByText("Send Reset Link"));
    await screen.findByText("Check your inbox", {}, { timeout: 10000 });
    expect(drawn()).not.toMatch(PANEL);
  });

  it("a field is solid white, and its edge turns lavender while it has focus", () => {
    render(<LoginScreen />);
    const email = () => look(screen.getByLabelText("Email"));
    expect(email()).toMatchObject({ backgroundColor: "#FFFFFF", color: "#1C1B22", borderColor: "#FFFFFF", borderWidth: 2 });
    fireEvent(screen.getByLabelText("Email"), "focus");
    expect(email()).toMatchObject({ borderColor: "#7C6BAE", boxShadow: "0 0 0 2px #FFFFFF" });
    fireEvent(screen.getByLabelText("Email"), "blur");
    expect(email().borderColor).toBe("#FFFFFF");
  });
});

describe("text on the gradient is white, heavy and never small", () => {
  const T = { timeout: 10000 };
  const type = (values) => {
    for (const [name, value] of Object.entries(values)) fireEvent.changeText(screen.getByLabelText(name), value);
  };
  const account = { Username: "megan", Email: "a@b.co", Password: "12345678", "Confirm password": "12345678" };

  it.each([
    ["landing", LandingScreen, async () => {}],
    ["login", LoginScreen, async () => {}],
    ["login, unverified", LoginScreen, async () => {
      mockAuth.signIn.mockRejectedValue(new Error("Please verify your email before logging in."));
      type({ Email: "a@b.co", Password: "x" });
      fireEvent.press(screen.getByText("Log in"));
      await screen.findByText("Send the email again", {}, T);
    }],
    ["register", RegisterScreen, async () => {}],
    ["register, an error", RegisterScreen, async () => {
      fireEvent.press(screen.getByText("Create Account"));
      await screen.findByText("All fields are required.", {}, T);
    }],
    ["register, sent", RegisterScreen, async () => {
      mockAuth.signUp.mockResolvedValue({});
      type(account);
      fireEvent.press(screen.getByText("Create Account"));
      await screen.findByText("Almost there!", {}, T);
    }],
    ["forgot password", ForgotPasswordScreen, async () => {}],
    ["forgot password, sent", ForgotPasswordScreen, async () => {
      type({ Email: "a@b.co" });
      fireEvent.press(screen.getByText("Send Reset Link"));
      await screen.findByText("Check your inbox", {}, T);
    }],
  ])("%s", async (_, Screen, reach) => {
    render(<Screen />);
    await reach();
    let seen = 0;
    for (const node of screen.UNSAFE_getAllByType(Text)) {
      // a Text inside a Text takes what it doesn't set from the one around it
      const chain = [];
      for (let n = node; n; n = n.parent) if (n.type === Text) chain.unshift(StyleSheet.flatten(n.props.style));
      const style = Object.assign({}, ...chain);
      if (style.color === "#7C6BAE") continue; // the white buttons' own text
      expect(style.color).toMatch(/^(#FFFFFF|white)$/);
      expect(style.fontFamily).toMatch(/_(600SemiBold|700Bold)$/);
      expect(style.fontSize).toBeGreaterThanOrEqual(15);
      seen++;
    }
    expect(seen).toBeGreaterThan(1);
  });
});

const VERIFY = "Please verify your email before logging in.";

async function failVerifyLogin(email = "  Megan@Example.com ") {
  mockAuth.signIn.mockRejectedValue(new Error(VERIFY));
  render(<LoginScreen />);
  fireEvent.changeText(screen.getByLabelText("Email"), email);
  fireEvent.changeText(screen.getByLabelText("Password"), "hunter2hunter2");
  fireEvent.press(screen.getByText("Log in"));
  await screen.findByText("Please verify your email, then log in.", {}, { timeout: 10000 });
}

describe("an unverified log in can ask for the email again", () => {
  it("offers the button only after the verify message", async () => {
    mockAuth.signIn.mockRejectedValue(new Error("Invalid credentials"));
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByLabelText("Email"), "a@b.co");
    fireEvent.changeText(screen.getByLabelText("Password"), "x");
    fireEvent.press(screen.getByText("Log in"));
    await screen.findByText("Invalid credentials", {}, { timeout: 10000 });
    expect(screen.queryByText("Send the email again")).toBeNull();
  });

  it("posts the trimmed, lower-cased email and then shows the server's message", async () => {
    mockResend.mockResolvedValue({ data: { message: "If that email needs verification, a new link has been sent." } });
    await failVerifyLogin();
    expect(screen.getByText("Didn't get the email? Check spam, or we can send it again.")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Send the email again" });
    fireEvent.press(button);
    await screen.findByText("If that email needs verification, a new link has been sent.", {}, { timeout: 10000 });
    expect(mockResend).toHaveBeenCalledWith("megan@example.com");
    expect(screen.getByRole("button", { name: "Send again in 0:59" }).props.accessibilityState.disabled).toBe(true);
    // pressing a disabled button does nothing
    fireEvent.press(screen.getByRole("button", { name: "Send again in 0:59" }));
    expect(mockResend).toHaveBeenCalledTimes(1);
  });

  it("shows the server's error when it fails, and lets them try again", async () => {
    mockResend.mockRejectedValue({ response: { data: { error: "We couldn't send the email just now. Please try again in a minute." } } });
    await failVerifyLogin();
    fireEvent.press(screen.getByRole("button", { name: "Send the email again" }));
    await screen.findByText("We couldn't send the email just now. Please try again in a minute.", {}, { timeout: 10000 });
    expect(screen.getByRole("button", { name: "Send the email again" }).props.accessibilityState.disabled).toBe(false);
  });
});

describe("register", () => {
  const fill = (password) => {
    fireEvent.changeText(screen.getByLabelText("Username"), "megan");
    fireEvent.changeText(screen.getByLabelText("Email"), "Megan@Example.com");
    fireEvent.changeText(screen.getByLabelText("Password"), password);
    fireEvent.changeText(screen.getByLabelText("Confirm password"), password);
    fireEvent.press(screen.getByText("Create Account"));
  };

  it("asks for the same 8 characters the server does", async () => {
    render(<RegisterScreen />);
    fill("1234567");
    expect(await screen.findByText("Password must be at least 8 characters.", {}, { timeout: 10000 })).toBeTruthy();
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });

  it("when the server couldn't send the email, says so and offers the button", async () => {
    mockAuth.signUp.mockResolvedValue({ message: "Account created. We couldn't send the verification email just now — use 'Send the email again' on the log in screen.", emailFailed: true });
    mockResend.mockResolvedValue({ data: { message: "If that email needs verification, a new link has been sent." } });
    render(<RegisterScreen />);
    fill("12345678");
    expect(await screen.findByText(/We couldn't send the verification email just now/, {}, { timeout: 10000 })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Send the email again" }));
    await waitFor(() => expect(mockResend).toHaveBeenCalledWith("megan@example.com"));
  });
});
