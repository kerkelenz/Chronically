import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PageHeader from "./PageHeader";

// NavHamburger reads the signed-in user; the header does not care who it is
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { username: "Megan", isAdmin: false }, logout: vi.fn() }),
}));

const renderHeader = (props) =>
  render(
    <MemoryRouter>
      <PageHeader {...props} />
    </MemoryRouter>,
  );

describe("PageHeader", () => {
  it("leads with the brand mark, which links home", () => {
    renderHeader({ title: "Trends" });
    const home = screen.getByRole("link", { name: "Chronically home" });
    expect(home.getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("heading", { level: 1, name: "Trends" })).toBeTruthy();
  });

  it("drops the mark when a page opts out", () => {
    renderHeader({ leading: null });
    expect(screen.queryByRole("link", { name: "Chronically home" })).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("puts a page's own leading element where the mark would be", () => {
    renderHeader({
      title: "From Chronicle",
      leading: <button aria-label="Back to profile">‹</button>,
    });
    expect(screen.getByRole("button", { name: "Back to profile" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Chronically home" })).toBeNull();
  });

  it("shows a subtitle under the title", () => {
    renderHeader({ title: "Good morning, Megan", subtitle: "Ready to check in?" });
    const heading = screen.getByRole("heading", { name: "Good morning, Megan" });
    expect(heading.nextElementSibling.textContent).toBe("Ready to check in?");
  });

  it("places a page's actions in order", () => {
    renderHeader({
      title: "Appointments",
      actions: (
        <>
          <button>My doctors</button>
          <button>Add</button>
        </>
      ),
    });
    const names = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") || b.textContent);
    // the menu button is gone: the app shell carries navigation now
    expect(names).toEqual(["My doctors", "Add"]);
  });

  it("owns the spacing, so pages cannot drift", () => {
    const { container } = renderHeader({ title: "Medications", actions: <button>Add</button> });
    const row = container.firstElementChild;
    expect(row.className).toBe("px-6 py-4 flex justify-between items-center");
    expect(row.firstElementChild.className).toBe("flex items-center gap-2.5");
    expect(row.lastElementChild.className).toBe("flex items-center gap-3");
  });
});

describe("the menu button", () => {
  // Navigation, the admin link and Log out moved out of the header: the app
  // shell's sidebar and tab bar (ui/AppShell.test.jsx) and Profile carry them.
  it("is no longer rendered: the app shell navigates", () => {
    renderHeader({ title: "Trends" });
    expect(screen.queryByRole("button", { name: /menu/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Spoon Center/ })).toBeNull();
  });
});
