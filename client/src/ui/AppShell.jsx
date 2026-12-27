import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { FiHome, FiTrendingUp, FiPackage, FiCalendar, FiRadio } from "react-icons/fi";
import { GiSpoon } from "react-icons/gi";
import { useAuth } from "../hooks/useAuth";
import { c, textStyle } from "../theme/applyTheme";
import { colors, size, space } from "../theme/tokens";
import { useScheme } from "../theme/scheme";
import BrandWordmark from "../components/BrandWordmark";
import UserAvatar from "./UserAvatar";
import { useHasSidebar } from "./useMediaQuery";

// The five destinations. Paths are the app's existing routes; "Visits" is only
// the label — sentences everywhere else keep "appointment". Profile is not a
// destination: it opens from the avatar.
const DESTINATIONS = [
  { label: "Today", short: "Today", path: "/dashboard", Icon: FiHome },
  { label: "Trends", short: "Trends", path: "/trends", Icon: FiTrendingUp },
  { label: "Medications", short: "Meds", path: "/medications", Icon: FiPackage },
  { label: "Spoons", short: "Spoons", path: "/spoons", Icon: GiSpoon },
  { label: "Visits", short: "Visits", path: "/appointments", Icon: FiCalendar },
];

const SIDEBAR_WIDTH = 232;
const BAR_HEIGHT = 64; // plus the home-indicator inset

const isActive = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

function Sidebar({ pathname, user }) {
  const scheme = useScheme();
  const linkStyle = (active) => ({
    display: "flex",
    alignItems: "center",
    gap: space[5],
    minHeight: size.touch,
    padding: `0 ${space[5]}px`,
    borderRadius: 12,
    textDecoration: "none",
    ...textStyle("body"),
    fontWeight: active ? 700 : 500,
    background: active ? c("accentSoft") : "transparent",
    color: active ? c("accentSoftInk") : c("ink"),
  });
  return (
    <aside
      className="ui"
      style={{
        position: "fixed",
        top: 0,
        bottom: 0,
        left: 0,
        width: SIDEBAR_WIDTH,
        boxSizing: "border-box",
        background: c("card"),
        borderRight: `1px solid ${c("line")}`,
        display: "flex",
        flexDirection: "column",
        padding: `${space[9]}px ${space[5]}px ${space[7]}px`,
        zIndex: 40,
      }}
    >
      <Link to="/dashboard" style={{ textDecoration: "none", padding: `0 ${space[3]}px`, marginBottom: space[9] }}>
        {/* lavender on white; in the dark the C matches the letters after it */}
        <BrandWordmark markColor={scheme === "dark" ? "ink" : "accent"} style={{ fontSize: 26, fontWeight: 500, color: c("ink") }} />
      </Link>
      <nav aria-label="Main" style={{ display: "flex", flexDirection: "column", gap: space[1] }}>
        {DESTINATIONS.map(({ label, path, Icon }) => {
          const active = isActive(pathname, path);
          return (
            <Link key={path} to={path} aria-current={active ? "page" : undefined} style={linkStyle(active)}>
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: space[1] }}>
        {user?.isAdmin === true && (
          <Link
            to="/admin/announcements"
            aria-current={isActive(pathname, "/admin/announcements") ? "page" : undefined}
            style={linkStyle(isActive(pathname, "/admin/announcements"))}
          >
            <FiRadio size={20} aria-hidden="true" />
            Announcements
          </Link>
        )}
        <Link
          to="/profile"
          aria-current={isActive(pathname, "/profile") ? "page" : undefined}
          style={{ ...linkStyle(isActive(pathname, "/profile")), minHeight: 56 }}
        >
          <UserAvatar user={user} size={36} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.username}</span>
        </Link>
      </div>
    </aside>
  );
}

function TabBar({ pathname }) {
  return (
    <nav
      aria-label="Main"
      className="ui"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        background: c("card"),
        borderTop: `1px solid ${c("line")}`,
        display: "grid",
        gridTemplateColumns: `repeat(${DESTINATIONS.length}, 1fr)`,
        paddingBottom: "env(safe-area-inset-bottom)",
        zIndex: 40,
      }}
    >
      {DESTINATIONS.map(({ short, path, Icon }) => {
        const active = isActive(pathname, path);
        return (
          <Link
            key={path}
            to={path}
            aria-current={active ? "page" : undefined}
            style={{
              height: BAR_HEIGHT,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              textDecoration: "none",
              color: active ? c("accent") : c("ink2"),
              ...textStyle("tab", { active }),
            }}
          >
            <Icon size={24} aria-hidden="true" />
            {short}
          </Link>
        );
      })}
    </nav>
  );
}

/** The browser's own bar takes `bg` in the app. The public pages set no colour, so it goes with the shell. */
function useThemeColor() {
  const scheme = useScheme();
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = colors[scheme].bg;
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [scheme]);
}

/**
 * The frame around every signed-in page: a sidebar from 768px up, a bottom
 * tab bar below that. Pages render inside.
 */
export default function AppShell({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const wide = useHasSidebar();
  useThemeColor();
  return (
    <>
      {wide ? <Sidebar pathname={pathname} user={user} /> : <TabBar pathname={pathname} />}
      <div
        data-testid="app-content"
        style={wide
          ? { marginLeft: SIDEBAR_WIDTH }
          : { paddingBottom: `calc(${BAR_HEIGHT}px + env(safe-area-inset-bottom))` }}
      >
        {children}
      </div>
    </>
  );
}
