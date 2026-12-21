import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import BrandWordmark from "../components/BrandWordmark";
import ResendVerification from "../components/ResendVerification";

function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/auth/login`,
        { email, password },
      );
      login(response.data.user, response.data.token);
      navigate("/dashboard");
    } catch (error) {
      const msg = error.response?.data?.error || "Something went wrong. Please try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden"
      style={{
        background:
          "linear-gradient(160deg, #7C6BAE 0%, #9B8EC4 55%, #C4A8C0 100%)",
      }}
    >
      <div
        className="petal"
        style={{
          left: "10%",
          animationDuration: "8s",
          animationDelay: "0s",
          bottom: "-10px",
        }}
      />
      <div
        className="petal"
        style={{
          left: "25%",
          animationDuration: "11s",
          animationDelay: "2s",
          bottom: "-10px",
        }}
      />
      <div
        className="petal"
        style={{
          left: "50%",
          animationDuration: "9s",
          animationDelay: "4s",
          bottom: "-10px",
        }}
      />
      <div
        className="petal"
        style={{
          left: "70%",
          animationDuration: "12s",
          animationDelay: "1s",
          bottom: "-10px",
        }}
      />
      <div
        className="petal"
        style={{
          left: "85%",
          animationDuration: "10s",
          animationDelay: "3s",
          bottom: "-10px",
        }}
      />

      <div
        className="absolute rounded-full opacity-30"
        style={{
          width: "200px",
          height: "200px",
          background: "#5C4E8A",
          filter: "blur(60px)",
          top: "-50px",
          left: "-50px",
        }}
      />
      <div
        className="absolute rounded-full opacity-30"
        style={{
          width: "150px",
          height: "150px",
          background: "#DEC8DA",
          filter: "blur(50px)",
          top: "50px",
          right: "-30px",
        }}
      />
      <div
        className="absolute rounded-full opacity-30"
        style={{
          width: "180px",
          height: "180px",
          background: "#9B8EC4",
          filter: "blur(55px)",
          bottom: "80px",
          left: "20px",
        }}
      />
      <div
        className="absolute rounded-full opacity-30"
        style={{
          width: "130px",
          height: "130px",
          background: "#C4A8C0",
          filter: "blur(45px)",
          bottom: "-20px",
          right: "40px",
        }}
      />

      <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-xs px-4">
        <h1
          className="text-3xl font-medium text-white"
          style={{ fontFamily: "Playfair Display, Georgia, serif" }}
        >
          <BrandWordmark />
        </h1>
        <p className="text-xs text-white/80 surface-panel rounded-full px-3 py-1">
          your daily companion for the chronic life.
        </p>

        <form
          onSubmit={handleSubmit}
          className="w-full flex flex-col gap-3 p-5 rounded-2xl surface-panel"
        >
          <p className="text-white font-medium text-sm">Welcome back</p>
          <input
            type="email"
            placeholder="Email" aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm text-white placeholder-white/60 outline-none glass-input transition-all duration-300"
            style={{
              background: "rgba(255,255,255,0.16)",
              border: "1px solid rgba(255,255,255,0.32)",
            }}
          />
          <input
            type="password"
            placeholder="Password" aria-label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm text-white placeholder-white/60 outline-none glass-input transition-all duration-300"
            style={{
              background: "rgba(255,255,255,0.16)",
              border: "1px solid rgba(255,255,255,0.32)",
            }}
          />

          {error && <p className="text-white/85 text-xs">{error}</p>}
          {error && error.toLowerCase().includes("verify") && <ResendVerification email={email} />}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-full bg-white font-medium text-sm mt-1 hover:scale-105 transition-all duration-200 shockwave-btn"
            style={{ color: "#7C6BAE", opacity: loading ? 0.7 : 1 }}
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2">
                <div
                  className="w-4 h-4 rounded-full border-2 animate-spin"
                  style={{
                    borderColor: "rgba(124,107,174,0.3)",
                    borderTopColor: "#7C6BAE",
                  }}
                />
                Logging in...
              </div>
            ) : (
              "Log in"
            )}
          </button>
        </form>
        <p className="text-white/80 text-xs surface-panel rounded-2xl px-4 py-2 text-center">
          Don't have an account?{" "}
          <Link to="/register" className="text-white underline">
            Sign up
          </Link>
        </p>
        <p className="text-white/80 text-xs surface-panel rounded-2xl px-4 py-2 text-center">
          <Link to="/forgot-password" className="text-white underline">
            Forgot your password?
          </Link>
        </p>
        <p className="text-white/80 text-xs surface-panel rounded-2xl px-4 py-2 text-center">
          <a href="/privacy" className="hover:underline">Privacy Policy</a>
          <span className="mx-2">·</span>
          <a href="/terms" className="hover:underline">Terms of Service</a>
        </p>
      </div>
    </div>
  );
}

export default LoginPage;
