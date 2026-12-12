import { useState } from "react";
import {
  Link,
  Navigate,
  NavLink,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { KeyRound, ArrowRight } from "lucide-react";
import AccessFrame from "../components/AccessFrame";
import Field from "../components/Field";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { passwordHint, passwordIssue } from "../utils/validators";

const titles = {
  login: "Sign in",
  signup: "Create account",
  forgot: "Forgot password?",
  verify: "Verify your email",
  reset: "Reset password",
};
export function PasswordFields() {
  return (
    <>
      <Field
        name="password"
        type="password"
        label="New password"
        minLength={12}
        maxLength={128}
        hint={passwordHint}
        autoComplete="new-password"
      />
      <Field
        name="confirm"
        type="password"
        label="Confirm password"
        maxLength={128}
        autoComplete="new-password"
      />
    </>
  );
}
export function checkPasswords(values) {
  const issue = passwordIssue(values.password);
  if (issue) throw Error(issue);
  if (values.password !== values.confirm)
    throw Error("The passwords don’t match.");
  delete values.confirm;
}
export default function Login() {
  const { pathname } = useLocation();
  return (
    <AccessFrame>
      <AccessForm key={pathname} />
    </AccessFrame>
  );
}
function AccessForm() {
  const { pathname, hash, state, search } = useLocation();
  const navigate = useNavigate();
  const mode = pathname.split("/")[1].toLowerCase();
  const {
    act,
    user,
    loading,
    expired,
    devMail,
    google,
    error: connection,
    refresh,
  } = useAuth();
  const { showMessage } = useUI();
  const [pending, setPending] = useState(false),
    [sent, setSent] = useState(false);
  const oauthError = new URLSearchParams(search).get("error");
  const [error, setError] = useState(
    oauthError === "existing"
      ? "This address already has a password account. Sign in with your password."
      : oauthError
        ? "Google sign-in failed. Please try again."
        : "",
  );
  const destination =
    /^\/(orders|order-confirmation|settings|account|checkout)(\?|$)/.test(
      state?.from,
    )
      ? state.from
      : "/account";
  const finish = ["verify", "reset"].includes(mode);
  if (user && !finish && mode !== "forgot")
    return <Navigate to={destination} replace />;
  async function submit(e) {
    e.preventDefault();
    if (pending) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setPending(true);
    setError("");
    try {
      if (finish) {
        checkPasswords(values);
        values.token = hash.slice(1);
      }
      await act(mode, values);
      if (mode === "signup" || mode === "forgot") setSent(true);
      else if (mode === "reset") {
        showMessage("Password updated. Sign in again.");
        navigate("/login", { replace: true });
      } else
        showMessage(
          mode === "verify" ? "Email verified. Welcome!" : "Welcome back.",
        );
      if (mode === "verify") navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      className="accessForm glass panel stack"
      id="authSection"
      tabIndex="-1"
      aria-labelledby="authTitle"
    >
      {["login", "signup"].includes(mode) ? (
        <nav className="accessTabs" aria-label="Account access">
          <NavLink to="/login" state={state}>
            Login
          </NavLink>
          <NavLink to="/signup" state={state}>
            Sign up
          </NavLink>
        </nav>
      ) : (
        <span className="eyebrow">
          <KeyRound /> ConsoleVault account
        </span>
      )}
      <h1 id="authTitle">{sent ? "Check your email" : titles[mode]}</h1>
      {connection && (
        <div role="alert">
          {connection} <button onClick={refresh}>Reconnect</button>
        </div>
      )}
      {expired && mode === "login" && (
        <p role="status">Your session expired. Sign in again to continue.</p>
      )}
      {sent ? (
        <>
          <p role="status">
            {mode === "signup"
              ? "Open the verification link to set your password."
              : "If the account exists, we’ll send a reset link."}{" "}
            Links expire after 30 minutes.
          </p>
          {devMail && (
            <p>Local demo mail appears in the terminal running the server.</p>
          )}
          <button onClick={() => setSent(false)}>Request another link</button>
        </>
      ) : (
        <>
          {mode === "signup" && (
            <p>Verify your email first, then choose your password.</p>
          )}
          {mode === "verify" && (
            <p>Choose a password to finish creating your account.</p>
          )}
          {mode === "forgot" && (
            <p>Enter your account email to request a reset link.</p>
          )}
          <form onSubmit={submit} className="stack" aria-busy={pending}>
            {mode === "signup" && (
              <Field
                name="name"
                autoComplete="name"
                label="Display name"
                maxLength={80}
              />
            )}
            {!finish && (
              <Field
                name="email"
                label="Email address"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                maxLength={254}
              />
            )}
            {mode === "login" && (
              <>
                <Field
                  name="password"
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  maxLength={128}
                />
                <Link to="/forgot" state={state}>
                  Forgot password?
                </Link>
              </>
            )}
            {finish && <PasswordFields />}
            {error && <p role="alert">{error}</p>}
            <button
              className="primary"
              disabled={pending || loading || !!connection}
            >
              {pending
                ? "Please wait…"
                : {
                    signup: "Send verification link",
                    forgot: "Send reset link",
                    verify: "Verify and sign in",
                    reset: "Save password",
                    login: "Sign in",
                  }[mode]}
              {!pending && <ArrowRight aria-hidden="true" />}
            </button>
          </form>
          {google && ["login", "signup"].includes(mode) && (
            <a href="/api/google" className="button">
              Continue with Google
            </a>
          )}
        </>
      )}
      {mode === "login" ? (
        <p>
          New here?{" "}
          <Link to="/signup" state={state}>
            Create account
          </Link>
        </p>
      ) : (
        <Link to="/login" state={state}>
          Back to sign in
        </Link>
      )}
      {finish && (
        <Link to={mode === "verify" ? "/signup" : "/forgot"}>
          Request a new link
        </Link>
      )}
    </section>
  );
}
