import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

/**
 * Any address the app doesn't have. A calm page and one way back, rather than
 * a blank screen. No Chronicle — this isn't one of his places.
 */
function NotFoundPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 text-center"
      style={{ background: "linear-gradient(160deg, #7C6BAE 0%, #9B8EC4 55%, #C4A8C0 100%)" }}
    >
      <div className="flex flex-col items-center px-8 py-10 rounded-3xl surface-panel max-w-sm w-full">
      <h1
        className="text-3xl font-medium text-white mb-3"
        style={{ fontFamily: "Playfair Display, Georgia, serif" }}
      >
        This page isn't here
      </h1>
      <p className="text-sm text-white/80 mb-8" style={{ fontFamily: "Lato, sans-serif" }}>
        The link may be old, or the address mistyped.
      </p>
      <button
        type="button"
        onClick={() => navigate(user ? "/dashboard" : "/")}
        className="px-8 py-3 rounded-full bg-white font-bold text-sm hover:scale-105 transition-all duration-200"
        style={{ color: "#7C6BAE", minHeight: 44 }}
      >
        {user ? "Go to your dashboard" : "Go to the home page"}
      </button>
      </div>
    </div>
  );
}

export default NotFoundPage;
