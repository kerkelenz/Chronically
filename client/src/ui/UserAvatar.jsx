import { c } from "../theme/applyTheme";

/** The user's photo, or their initials on accentSoft. Decorative: the control around it carries the name. */
export default function UserAvatar({ user, size = 44 }) {
  const box = { width: size, height: size, borderRadius: size / 2, flexShrink: 0 };
  if (user?.avatar) {
    return <img src={user.avatar} alt="" aria-hidden="true" style={{ ...box, objectFit: "cover", display: "block" }} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{
        ...box,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: c("accentSoft"),
        color: c("accentSoftInk"),
        fontWeight: 700,
        fontSize: Math.round(size * 0.36),
      }}
    >
      {(user?.username || "").slice(0, 2).toUpperCase()}
    </span>
  );
}
