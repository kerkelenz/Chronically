import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Card, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";

/**
 * Any address the app doesn't have. A calm page and one way back, rather than
 * a blank screen. No Chronicle — this isn't one of his places.
 */
function NotFoundPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div
      className="ui"
      style={{
        minHeight: "100dvh", boxSizing: "border-box", padding: space.screen, background: c("bg"),
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <Card style={{ width: "100%", maxWidth: 384, boxSizing: "border-box", padding: space[9], textAlign: "center" }}>
        <h1 style={{ ...textStyle("heading"), color: c("ink"), margin: 0 }}>This page isn&apos;t here</h1>
        <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: `${space[5]}px 0 ${space[7]}px` }}>
          The link may be old, or the address mistyped.
        </p>
        <Button
          label={user ? "Go to your dashboard" : "Go to the home page"}
          onPress={() => navigate(user ? "/dashboard" : "/")}
        />
      </Card>
    </div>
  );
}

export default NotFoundPage;
