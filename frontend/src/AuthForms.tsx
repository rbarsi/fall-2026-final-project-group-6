import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  signup,
  login,
  getCurrentUser,
  type User
} from "./auth";

type AuthFormsProps = {
  onLogin: (user: User) => void;
};

// The Log In page (/login). It also switches to the Create Account form.
export function AuthForms({ onLogin }: AuthFormsProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const pageState = location.state as { from?: string; message?: string } | null;

  // Return to the page the student was on before logging in
  const returnTo =
    pageState?.from && !["/login", "/profile"].includes(pageState.from)
      ? pageState.from
      : "/";

  const [mode, setMode] = useState<"login" | "signup">("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState(pageState?.message ?? "");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  // Someone who is already logged in goes to their profile instead
  useEffect(() => {
    let active = true;

    getCurrentUser()
      .then((currentUser) => {
        if (active && currentUser) navigate("/profile", { replace: true });
      })
      .catch(() => {
        if (active) setError("Could not check login status.");
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  function switchMode(nextMode: "login" | "signup") {
    setMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (mode === "signup") {
      if (!name.trim()) {
        setError("Please enter your name.");
        return;
      }

      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }

      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        await signup(name.trim(), email.trim(), password);

        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setMessage("Account created! Please log in.");
      } else {
        await login(email.trim(), password);

        const currentUser = await getCurrentUser();

        if (!currentUser) {
          throw new Error("Unable to load your login session.");
        }

        onLogin(currentUser);
        navigate(returnTo, { replace: true });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return <p>Checking login status...</p>;
  }

  return (
    <section className="card auth-card">
      <h2>{mode === "signup" ? "Create Account" : "Log In"}</h2>

      <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
        {mode === "signup" && (
          <div className="form-field">
            <label htmlFor="signup-name">Full Name</label>
            <input
              id="signup-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>
        )}

        <div className="form-field">
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={
              mode === "signup" ? "new-password" : "current-password"
            }
            required
          />
        </div>

        {mode === "signup" && (
          <div className="form-field">
            <label htmlFor="confirm-password">Confirm Password</label>
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
        )}

        {error && <p role="alert" className="form-error">{error}</p>}
        {message && <p role="status" className="form-message">{message}</p>}

        <button type="submit" disabled={loading}>
          {loading
            ? "Please wait..."
            : mode === "signup"
              ? "Create Account"
              : "Log In"}
        </button>
      </form>

      <p className="auth-switch">
        {mode === "login"
          ? "Don't have an account?"
          : "Already have an account?"}{" "}
        <button
          type="button"
          className="button-link"
          onClick={() => switchMode(mode === "login" ? "signup" : "login")}
        >
          {mode === "login" ? "Create one" : "Log in"}
        </button>
      </p>
    </section>
  );
}
