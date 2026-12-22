import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

const auth = vi.hoisted(() => ({ user: null }));
vi.mock("./hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user, token: auth.user ? "t" : null, loading: false, login: vi.fn(), logout: vi.fn() }) }));

beforeEach(() => {
  auth.user = null;
  window.history.pushState({}, "", "/no-such-page");
});

describe("an address the app doesn't have", () => {
  it("shows a page, not a blank screen", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "This page isn't here" })).toBeTruthy();
    expect(screen.getByText("The link may be old, or the address mistyped.")).toBeTruthy();
  });

  it("logged out, the one button goes to the home page", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Go to the home page" }));
    expect(window.location.pathname).toBe("/");
  });

  it("logged in, it says dashboard", () => {
    auth.user = { id: 1, username: "Megan" };
    render(<App />);
    expect(screen.getByRole("button", { name: "Go to your dashboard" })).toBeTruthy();
  });

  it("does not swallow real routes", () => {
    window.history.pushState({}, "", "/support");
    render(<App />);
    expect(screen.queryByText("This page isn't here")).toBeNull();
  });
});
