import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import AuthError from "../components/AuthError";
import ResendVerification from "../components/ResendVerification";

function RegisterPage() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [emailFailedMessage, setEmailFailedMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    // same rule as the server (8 to 72), checked before we ask it
    if (password.length < 8 || password.length > 72) {
      setError("Password must be between 8 and 72 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/auth/register`,
        { username: username.trim(), email: email.trim().toLowerCase(), password },
      );
      // the account exists either way; say so plainly if the email didn't go
      if (res.data?.emailFailed) setEmailFailedMessage(res.data.message);
      setSubmitted(true);
    } catch (error) {
      setError(
        error.response?.data?.error ||
          "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="front min-h-screen py-10 flex flex-col items-center justify-center relative overflow-hidden"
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
          Chronically
        </h1>
        <p className="front-tagline">
          your daily companion for the chronic life.
        </p>

        <div className="w-full flex flex-col gap-3 mt-2">
          {submitted ? (
            <>
              <p className="front-title">Check your email</p>
              <p className="front-text">
                {emailFailedMessage || (
                  <>We sent a verification link to <span className="font-bold">{email.trim().toLowerCase()}</span>. Click it to activate your account.</>
                )}
              </p>
              <ResendVerification email={email} />
              <button
                onClick={() => navigate("/login")}
                className="w-full py-2 rounded-full bg-white font-bold text-sm mt-1 hover:scale-105 transition-all duration-200 shockwave-btn"
                style={{ color: "#7C6BAE" }}
              >
                Go to log in
              </button>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <p className="front-title">Create account</p>
              <input
                type="text"
                placeholder="Username" aria-label="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="front-field w-full rounded-lg text-sm"
              />
              <input
                type="email"
                placeholder="Email" aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="front-field w-full rounded-lg text-sm"
              />
              <input
                type="password"
                placeholder="Password" aria-label="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="front-field w-full rounded-lg text-sm"
              />
              <AuthError message={error} />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 rounded-full bg-white font-bold text-sm mt-1 hover:scale-105 transition-all duration-200 shockwave-btn"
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
                    Creating account...
                  </div>
                ) : (
                  "Create Account"
                )}
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-col gap-4 mt-3">
          <p className="front-text text-center">
            Already have an account?{" "}
            <Link to="/login" className="underline">
              Log in
            </Link>
          </p>
          <p className="front-text text-center mt-5">
            <a href="/privacy" className="underline">Privacy Policy</a>
            <span className="mx-2">·</span>
            <a href="/terms" className="underline">Terms of Service</a>
          </p>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;
