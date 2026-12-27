import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";
import ForgotPasswordPage from "./ForgotPasswordPage";
import ResetPasswordPage from "./ResetPasswordPage";
import LandingPage from "./LandingPage";
import VerifyEmailPage from "./VerifyEmailPage";
import PrivacyPolicyPage from "./PrivacyPolicyPage";
import TermsPage from "./TermsPage";
import DeleteAccountPage from "./DeleteAccountPage";
import axios from "axios";

vi.mock("axios", () => ({ default: { post: vi.fn(async () => ({ data: {} })), get: vi.fn() } }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: null, login: vi.fn() }) }));

// render a page at its route, with a stand-in for wherever its links lead
function renderAt(path, element) {
  let where = null;
  function Where() {
    where = useLocation().pathname;
    return null;
  }
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path={path.split("?")[0]} element={element} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { where: () => where };
}

describe("the front door is reachable by keyboard", () => {
  // These links were <span onClick>, which a keyboard cannot reach at all.
  it.each([
    ["/login", "Sign up", "/register", <LoginPage key="l" />],
    ["/login", "Forgot your password?", "/forgot-password", <LoginPage key="l" />],
    ["/register", "Log in", "/login", <RegisterPage key="r" />],
    ["/forgot-password", "Log in", "/login", <ForgotPasswordPage key="f" />],
  ])("%s: tab to “%s”, press Enter, arrive at %s", async (path, linkName, target, page) => {
    const user = userEvent.setup();
    const nav = renderAt(path, page);
    const link = screen.getByRole("link", { name: linkName });

    // tab through the page until the link has focus, as a keyboard user would
    for (let i = 0; i < 20 && document.activeElement !== link; i++) await user.tab();
    expect(document.activeElement).toBe(link);

    await user.keyboard("{Enter}");
    expect(nav.where()).toBe(target);
  });
});

describe("every field announces its name", () => {
  it.each([
    ["/login", <LoginPage key="l" />, ["Email", "Password"]],
    ["/register", <RegisterPage key="r" />, ["Username", "Email", "Password"]],
    ["/forgot-password", <ForgotPasswordPage key="f" />, ["Email"]],
    ["/reset-password?token=t", <ResetPasswordPage key="p" />, ["New password", "Confirm new password"]],
  ])("%s", async (path, page, names) => {
    renderAt(path, page);
    for (const name of names) {
      // resolves the accessible name the way assistive tech does; awaited
      // because the reset page checks its link with the server first
      expect(await screen.findByLabelText(name)).toBeTruthy();
    }
    // and nothing on the page is a field without one
    const fields = document.querySelectorAll("input:not([type=hidden]):not([aria-hidden=true]), select, textarea");
    expect(fields.length).toBe(names.length);
  });
});

describe("no panels: content sits directly on the gradient", () => {
  // the old panel's colour, constant and class, however they are spelled
  const PANEL = /52,\s*38,\s*86|surface.panel/i;

  it.each([
    ["/", <LandingPage key="a" />],
    ["/login", <LoginPage key="l" />],
    ["/register", <RegisterPage key="r" />],
    ["/forgot-password", <ForgotPasswordPage key="f" />],
    ["/reset-password?token=t", <ResetPasswordPage key="p" />],
    ["/verify-email", <VerifyEmailPage key="v" />],
    ["/privacy", <PrivacyPolicyPage key="pp" />],
    ["/terms", <TermsPage key="t" />],
    ["/delete-account", <DeleteAccountPage key="d" />],
  ])("%s", async (path, page) => {
    renderAt(path, page);
    if (path.startsWith("/reset")) await screen.findByLabelText("New password");
    expect(document.body.innerHTML).toContain("gradient(160deg");
    expect(document.body.innerHTML).not.toMatch(PANEL);
    // fields are the solid white ones, never the old see-through ones
    for (const field of document.querySelectorAll("input:not([aria-hidden=true]), textarea")) {
      expect(field.className).toContain("front-field");
      expect(field.style.background).toBe("");
    }
    // every text link can be told apart without colour
    for (const link of screen.queryAllByRole("link")) expect(link.className).toMatch(/(^|\s)underline/);
  });

  it("a failed log in still shows its message, as plain text in the form", async () => {
    const user = userEvent.setup();
    vi.mocked(axios.post).mockRejectedValueOnce({ response: { data: { error: "Invalid credentials" } } });
    renderAt("/login", <LoginPage />);
    await user.click(screen.getByRole("button", { name: "Log in" }));
    const message = await screen.findByText("Invalid credentials");
    expect(message.parentElement.tagName).toBe("FORM");
    // announced, and marked by a glyph only sighted people get
    expect(screen.getByRole("alert")).toBe(message);
    expect(message.textContent).toBe("Invalid credentials");
    expect(within(message).getByTestId("warning-glyph").getAttribute("aria-hidden")).toBe("true");
    expect(document.body.innerHTML).not.toMatch(PANEL);
  });

  it("delete account: the message and the confirmation are plain text too", async () => {
    const user = userEvent.setup();
    renderAt("/delete-account", <DeleteAccountPage />);
    await user.click(screen.getByRole("button", { name: "Request deletion" }));
    expect(screen.getByText("Please enter your account email.")).toBeTruthy();
    await user.type(screen.getByLabelText("Your account email"), "a@b.co");
    vi.mocked(axios.post).mockResolvedValueOnce({ data: {} });
    await user.click(screen.getByRole("button", { name: "Request deletion" }));
    expect(await screen.findByText(/Request received/)).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(PANEL);
  });
});

describe("text on the gradient is white, heavy and never small", () => {
  // what index.css gives each class; jsdom does not load it
  const css = readFileSync("src/index.css", "utf8");
  const rule = (selector) => Object.fromEntries([...css.split(`\n${selector} {`)[1].split("}")[0].matchAll(/([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
  const shared = rule(".front-text");

  it("the three styles are", () => {
    for (const own of [{}, rule(".front-tagline"), rule(".front-title")]) {
      const style = { ...shared, ...own };
      expect(style.color).toMatch(/^.f{6}$/);
      expect(Number(style["font-weight"])).toBeGreaterThanOrEqual(600);
      expect(parseFloat(style["font-size"])).toBeGreaterThanOrEqual(15);
      expect(style["text-shadow"]).toMatch(/^0 1px 3px \S+40, 28, 72, 0\.35\)$/);
    }
  });

  const fail = (message) => vi.mocked(axios.post).mockRejectedValueOnce({ response: { status: 400, data: { error: message } } });
  it.each([
    ["landing", "/", <LandingPage key="a" />],
    ["login", "/login", <LoginPage key="l" />],
    ["login, unverified", "/login", <LoginPage key="lv" />, "Log in", () => fail("Please verify your email before logging in.")],
    ["register", "/register", <RegisterPage key="r" />],
    ["register, too short", "/register", <RegisterPage key="re" />, "Create Account"],
    ["forgot password", "/forgot-password", <ForgotPasswordPage key="f" />],
    ["forgot password, sent", "/forgot-password", <ForgotPasswordPage key="fs" />, "Send reset link"],
    ["reset password, expired", "/reset-password?token=t", <ResetPasswordPage key="p" />, null, () => fail("This link has expired.")],
    ["reset password, too short", "/reset-password?token=t", <ResetPasswordPage key="ps" />, "Reset password"],
    ["verify email, failed", "/verify-email", <VerifyEmailPage key="v" />],
  ])("%s uses only those", async (_, path, page, press, before) => {
    vi.mocked(axios.post).mockReset().mockResolvedValue({ data: {} });
    before?.();
    const user = userEvent.setup();
    renderAt(path, page);
    if (press) await user.click(await screen.findByRole("button", { name: press }));
    await act(async () => {});
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let seen = 0;
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      // the wordmark is a logo, and the buttons have their own fill
      if (!walker.currentNode.data.trim() || el.closest("h1")) continue;
      if (el.closest("button") && !el.closest(".front-text")) continue;
      expect(el.closest(".front-text, .front-tagline, .front-title"), walker.currentNode.data).toBeTruthy();
      for (let node = el; node && node !== document.body; node = node.parentElement) {
        expect(node.className).not.toMatch(/\btext-(xs|sm|\[)|font-(light|normal|medium)/);
      }
      seen++;
    }
    expect(seen).toBeGreaterThan(1);
  });
});

describe("an unverified account can ask for the email again", () => {
  const VERIFY = "Please verify your email before logging in.";
  const SENT = "If that email needs verification, a new link has been sent.";
  beforeEach(() => vi.mocked(axios.post).mockReset());

  async function failVerifyLogin(user) {
    vi.mocked(axios.post).mockRejectedValueOnce({ response: { data: { error: VERIFY } } });
    renderAt("/login", <LoginPage />);
    await user.type(screen.getByLabelText("Email"), " Megan@Example.com ");
    await user.type(screen.getByLabelText("Password"), "hunter2hunter2");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText(VERIFY);
  }

  it("a wrong password does not offer it", async () => {
    const user = userEvent.setup();
    vi.mocked(axios.post).mockRejectedValueOnce({ response: { data: { error: "Invalid credentials" } } });
    renderAt("/login", <LoginPage />);
    await user.type(screen.getByLabelText("Email"), "a@b.co");
    await user.type(screen.getByLabelText("Password"), "x");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText("Invalid credentials");
    expect(screen.queryByRole("button", { name: "Send the email again" })).toBeNull();
  });

  it("posts the typed email, shows the server's message, then waits 60 seconds", async () => {
    const user = userEvent.setup();
    await failVerifyLogin(user);
    expect(screen.getByText("Didn't get the email? Check spam, or we can send it again.")).toBeTruthy();

    vi.mocked(axios.post).mockResolvedValueOnce({ data: { message: SENT } });
    await user.click(screen.getByRole("button", { name: "Send the email again" }));

    expect((await screen.findByText(SENT)).getAttribute("role")).toBe("status");
    const [url, body] = vi.mocked(axios.post).mock.calls.at(-1);
    expect(url).toMatch(/\/api\/auth\/resend-verification$/);
    expect(body).toEqual({ email: "megan@example.com" });

    const wait = screen.getByRole("button", { name: "Send again in 0:59" });
    expect(wait.disabled).toBe(true);
    await user.click(wait);
    expect(vi.mocked(axios.post).mock.calls.filter(([u]) => u.includes("resend-verification"))).toHaveLength(1);
  });

  it("shows the server's error when it fails and leaves the button usable", async () => {
    const user = userEvent.setup();
    await failVerifyLogin(user);
    vi.mocked(axios.post).mockRejectedValueOnce({ response: { data: { error: "We couldn't send the email just now. Please try again in a minute." } } });
    await user.click(screen.getByRole("button", { name: "Send the email again" }));
    expect(await screen.findByText("We couldn't send the email just now. Please try again in a minute.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send the email again" }).disabled).toBe(false);
  });

  it("after sign-up, the check-your-email screen has the same button, and says so if the email failed", async () => {
    const user = userEvent.setup();
    const message = "Account created. We couldn't send the verification email just now — use 'Send the email again' on the log in screen.";
    vi.mocked(axios.post).mockResolvedValueOnce({ data: { message, emailFailed: true } });
    renderAt("/register", <RegisterPage />);
    await user.type(screen.getByLabelText("Username"), "megan");
    await user.type(screen.getByLabelText("Email"), "Megan@Example.com");
    await user.type(screen.getByLabelText("Password"), "12345678");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(/We sent a verification link/)).toBeNull();
    expect(screen.getByRole("button", { name: "Send the email again" })).toBeTruthy();
  });

  it("a short password is stopped before the server is asked", async () => {
    const user = userEvent.setup();
    renderAt("/register", <RegisterPage />);
    await user.type(screen.getByLabelText("Username"), "megan");
    await user.type(screen.getByLabelText("Email"), "m@e.co");
    await user.type(screen.getByLabelText("Password"), "1234567");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByText("Password must be between 8 and 72 characters.")).toBeTruthy();
    expect(axios.post).not.toHaveBeenCalled();
  });
});
