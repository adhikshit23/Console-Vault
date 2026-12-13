import { useEffect, useRef, useState } from "react";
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
import ProfileFields from "../components/ProfileFields";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { passwordHint, passwordIssue } from "../utils/validators";
import { accountDestination } from "../utils/accountDestination";

const googleErrors = new Map([
  [
    "existing",
    "That email is already registered. Sign in with your password to access your account.",
  ],
  [
    "cancelled",
    "Google sign-in was cancelled. You can try again or continue with email.",
  ],
  ["limited", "Too many attempts. Try again in 15 minutes."],
  ["unavailable", "Google sign-in is unavailable. Please use email for now."],
  ["offline", "We couldn’t connect to the store. Please try signing in again."],
  [
    "google",
    "Google couldn’t verify your account. Try again with a verified Google email.",
  ],
]);

function GoogleAccess({
  mode,
  destination,
  disabled,
  available,
  initialError,
}) {
  const [opening, setOpening] = useState(false);
  const noticeRef = useRef(null);
  const notice =
    opening || disabled ? null : available ? initialError : "unavailable";
  useEffect(() => {
    // A callback can return to the top of the page on a small screen.
    if (initialError && notice === initialError) noticeRef.current?.focus();
  }, [initialError, notice]);
  useEffect(() => {
    // Re-enable the button if the browser restores this page from history.
    const restore = () => setOpening(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  function start() {
    setOpening(true);
    const params = new URLSearchParams({ mode, returnTo: destination });
    window.location.assign("/api/google?" + params);
  }
  return (
    <>
      <div className="emailDivider">or</div>
      <button
        className="googleAccess"
        type="button"
        aria-busy={opening}
        aria-describedby={googleErrors.has(notice) ? "googleNotice" : undefined}
        disabled={disabled || opening || !available}
        onClick={start}
      >
        <img src="/google-signin.png" width="40" height="40" alt="" />
        {opening
          ? "Opening Google…"
          : mode === "signup"
            ? "Sign up with Google"
            : "Sign in with Google"}
      </button>
      {googleErrors.has(notice) && (
        <div
          id="googleNotice"
          className="googleNotice"
          role="status"
          ref={noticeRef}
          tabIndex={-1}
        >
          {googleErrors.get(notice)}
          {import.meta.env.DEV && notice === "unavailable" && (
            <details>
              <summary>Local setup</summary>
              <p>
                Register this redirect URI for a Google Web application client.
              </p>
              <code>{window.location.origin}/api/google/callback</code>
              <p>
                Save the downloaded JSON as{" "}
                <code>.data/google-client.json</code> and restart the dev
                server.
              </p>
            </details>
          )}
        </div>
      )}
    </>
  );
}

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
  const { pathname, hash, state: routeState, search } = useLocation();
  const navigate = useNavigate();
  const mode = pathname.split("/")[1].toLowerCase();
  const {
    act,
    user,
    loading,
    expired,
    devMail,
    google,
    googleSignup,
    error: connection,
    refresh,
  } = useAuth();
  const { showMessage } = useUI();
  const [pending, setPending] = useState(false),
    [sent, setSent] = useState(false),
    [reconnecting, setReconnecting] = useState(false);
  const params = new URLSearchParams(search);
  const [error, setError] = useState("");
  const destination = accountDestination(
    routeState?.from ?? params.get("returnTo"),
  );
  const state = { from: destination };
  const completingGoogle =
    mode === "signup" && params.get("google") === "finish";
  const finish = ["verify", "reset"].includes(mode);
  if (user && !finish && mode !== "forgot")
    return <Navigate to={destination} replace />;
  async function reconnect() {
    setReconnecting(true);
    try {
      await refresh();
    } finally {
      setReconnecting(false);
    }
  }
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
      if (completingGoogle) {
        await act("googlesignup", { ...values, email: googleSignup.email });
        showMessage("Welcome to ConsoleVault!");
        navigate(destination, { replace: true });
        return;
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
      <h1 id="authTitle">
        {sent
          ? "Check your email"
          : completingGoogle
            ? "Complete your profile"
            : titles[mode]}
      </h1>
      {connection && (
        <div className="accessConnection" role="alert">
          <span>{connection}</span>
          <button type="button" onClick={reconnect} disabled={reconnecting}>
            {reconnecting ? "Connecting…" : "Reconnect"}
          </button>
        </div>
      )}
      {expired && mode === "login" && (
        <p role="status">Your session expired. Sign in again to continue.</p>
      )}
      {completingGoogle ? (
        loading ? (
          <p role="status">Checking Google sign-up...</p>
        ) : googleSignup ? (
          <form onSubmit={submit} className="stack" aria-busy={pending}>
            <p>Continue with {googleSignup.email}</p>
            <ProfileFields user={googleSignup} />
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={pending || !!connection}>
              {pending ? "Please wait..." : "Create account"}
            </button>
          </form>
        ) : (
          !connection && (
            <p role="alert">
              Google sign-up expired.{" "}
              <Link to="/signup" state={state}>
                Try again
              </Link>
            </p>
          )
        )
      ) : sent ? (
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
          {mode === "verify" && (
            <p>Choose a password to finish creating your account.</p>
          )}
          {mode === "forgot" && (
            <p>Enter your account email to request a reset link.</p>
          )}
          <form onSubmit={submit} className="stack" aria-busy={pending}>
            {(mode === "login" || mode === "signup") && <ProfileFields />}
            {!finish && (
              <Field
                name="email"
                label="Email address"
                type="email"
                placeholder="Enter Email Address"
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
          {["login", "signup"].includes(mode) && (
            <GoogleAccess
              mode={mode}
              destination={destination}
              disabled={loading || pending || !!connection}
              available={google}
              initialError={params.get("error")}
            />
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
