import { Link } from "react-router-dom";
import { FiHome, FiTrendingUp, FiPackage, FiUser, FiCalendar } from "react-icons/fi";
import { GiSpoon } from "react-icons/gi";

const NAV_ITEMS = [
  { label: "Dashboard",    mobileLabel: "Home",    path: "/dashboard",    Icon: FiHome },
  { label: "Spoon Center", mobileLabel: "Spoons",  path: "/spoons",       Icon: GiSpoon },
  { label: "Trends",       mobileLabel: "Trends",  path: "/trends",       Icon: FiTrendingUp },
  { label: "Medications",  mobileLabel: "Meds",    path: "/medications",  Icon: FiPackage },
  { label: "Appointments", mobileLabel: "Appts",   path: "/appointments", Icon: FiCalendar },
  { label: "Profile",      mobileLabel: "Profile", path: "/profile",      Icon: FiUser },
];

/**
 * The header menu used to hold every destination, the admin link and Log out.
 * The app shell (ui/AppShell.jsx) now provides navigation on every signed-in
 * page — the sidebar carries the destinations, the admin link and the profile;
 * Log out lives on Profile — so this renders nothing. PageHeader still calls
 * it, and stays untouched until each page is redesigned.
 */
export function NavHamburger() {
  return null;
}

/** The old bottom bar. No page renders it any more; the app shell replaced it. */
function Navigation() {
  const pathname = window.location.pathname;
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden"
      style={{ background: "white", borderTop: "1px solid #DDD5EE" }}
    >
      <div className="grid grid-cols-6">
        {NAV_ITEMS.map(({ mobileLabel, path, Icon }) => {
          const isActive = pathname === path;
          return (
            <Link
              key={path}
              to={path}
              className="flex flex-col items-center gap-0.5 py-2 mx-0.5 rounded-xl"
              style={{
                color:      isActive ? "#7C6BAE" : "#6B5F7A",
                background: isActive ? "#F0EBF8" : "transparent",
                fontWeight: isActive ? "500" : "400",
              }}
            >
              <Icon size={20} />
              <span style={{ fontSize: "11px" }}>{mobileLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default Navigation;
