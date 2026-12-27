import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as Sentry from "@sentry/react";
import SupportPage from "./SupportPage";
import NotFoundPage from "./NotFoundPage";
import ErrorBoundary from "../components/ErrorBoundary";
import { colors } from "../theme/tokens";
import { SUPPORT_CLOSING, SUPPORT_INTRO, SUPPORT_RESOURCES, SUPPORT_TITLE } from "../utils/supportResources";

const auth = vi.hoisted(() => ({ user: null }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

describe("Support", () => {
  it("every resource, in order, named by what it does, opening what it did before", () => {
    render(<MemoryRouter><SupportPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: SUPPORT_TITLE })).toBeTruthy();
    for (const words of [SUPPORT_INTRO, SUPPORT_CLOSING]) expect(screen.getByText(words)).toBeTruthy();
    const links = screen.getAllByRole("link");
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual(SUPPORT_RESOURCES.map((r) => r.a11y));
    for (const a of links) expect(a.getAttribute("aria-label")).toMatch(/^(Call|Text|Open) /);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["tel:988", "sms:741741?body=HOME", "https://findahelpline.com", "tel:911"]);
    expect(links.map((a) => a.target)).toEqual(["", "", "_blank", ""]);
    expect(links[2].rel).toBe("noopener noreferrer");
    expect(screen.getByRole("button", { name: "Go back" })).toBeTruthy();
  });
});

describe("Not found", () => {
  it.each([[null, "Go to the home page"], [{ id: 1 }, "Go to your dashboard"]])("one way back (%s)", (user, label) => {
    auth.user = user;
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "This page isn't here" })).toBeTruthy();
    expect(screen.getByText("The link may be old, or the address mistyped.")).toBeTruthy();
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
  });
});

describe("the error page", () => {
  it("shows its card, in its own colours, when a child throws with no theme applied", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const Child = () => { throw new Error("boom"); };
    expect(document.documentElement.style.getPropertyValue("--c-bg")).toBe("");
    const { container } = render(<ErrorBoundary><Child /></ErrorBoundary>);
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.getByText("The page hit an unexpected error — reloading usually fixes it.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
    expect(container.firstChild.style.getPropertyValue("--c-bg")).toBe(colors.light.bg);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });
});
