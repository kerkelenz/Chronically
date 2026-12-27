import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppShell from "./AppShell";
import { setThemeSetting } from "../theme/scheme";

const auth = vi.hoisted(() => ({ user: { id: 1, username: "Megan", isAdmin: false } }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user }) }));

// jsdom has no layout, so the breakpoint is answered the way the browser would
// answer AppShell's own query: (min-width: 768px) matches when the window is wide
function atWidth(width) {
  window.matchMedia = (query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: width >= min, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
      dispatchEvent: () => false,
    };
  };
}
const original = window.matchMedia;
afterEach(() => { window.matchMedia = original; auth.user = { id: 1, username: "Megan", isAdmin: false }; });

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell><p>Page content</p></AppShell>
    </MemoryRouter>,
  );

describe("AppShell", () => {
  it.each([["light", "accent"], ["dark", "ink"]])("in %s, the C of the sidebar wordmark is the %s token", (scheme, token) => {
    atWidth(1024);
    setThemeSetting(scheme);
    renderAt("/trends");
    const mark = screen.getByRole("img", { name: "Chronically" }).firstElementChild;
    expect(mark.getAttribute("style")).toContain(`var(--c-${token})`);
    setThemeSetting("light");
  });

  it("at 1024px: a sidebar with the wordmark, five links, the current one marked, and the profile", () => {
    atWidth(1024);
    renderAt("/trends");
    const nav = screen.getByRole("navigation", { name: "Main" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Today", "Trends", "Medications", "Spoons", "Visits"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/dashboard", "/trends", "/medications", "/spoons", "/appointments"]);
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Trends"]);
    expect(screen.getByRole("img", { name: "Chronically" })).toBeTruthy();
    const profile = screen.getByRole("link", { name: /Megan/ });
    expect(profile.getAttribute("href")).toBe("/profile");
    expect(screen.queryByRole("link", { name: "Announcements" })).toBeNull();
    expect(screen.getByText("Page content")).toBeTruthy();
  });

  it("admins also get the announcements link", () => {
    atWidth(1024);
    auth.user = { ...auth.user, isAdmin: true };
    renderAt("/dashboard");
    expect(screen.getByRole("link", { name: "Announcements" }).getAttribute("href")).toBe("/admin/announcements");
  });

  it("at 390px: a bottom bar with five short labels, and no sidebar", () => {
    atWidth(390);
    renderAt("/medications");
    const navs = screen.getAllByRole("navigation");
    expect(navs).toHaveLength(1);
    const links = within(navs[0]).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Today", "Trends", "Meds", "Spoons", "Visits"]);
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Meds"]);
    expect(document.querySelector("aside")).toBeNull();
    expect(screen.queryByRole("img", { name: "Chronically" })).toBeNull();
    // the content clears the bar
    expect(screen.getByTestId("app-content").style.paddingBottom).toContain("64px");
  });
});
