import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Field from "../components/Field";
import { accountDestination } from "../utils/accountDestination";
import ProfileFields from "../components/ProfileFields";
import Dialog from "../components/Dialog";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { PasswordFields, checkPasswords } from "./Login";
export default function Settings() {
  const { state } = useLocation();
  const { user, act } = useAuth(),
    { showMessage } = useUI(),
    navigate = useNavigate();
  const [deleting, ask] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState({});
  const submit = (route) => async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setPending(true);
    setError({});
    try {
      if (route === "password") checkPasswords(values);
      await act(route, values);
      if (route === "profile" && state?.completeProfile)
        navigate(accountDestination(state.completeProfile), { replace: true });
      if (route === "delete") navigate("/", { replace: true });
      if (route === "password") form.reset();
      showMessage(
        {
          profile: "Profile updated.",
          password: "Password updated. Other sessions ended.",
          delete: "Account deleted.",
        }[route],
      );
    } catch (err) {
      setError({ [route]: err.message });
    } finally {
      setPending(false);
    }
  };
  const current = (
    <Field
      name="current"
      label="Current password"
      type="password"
      autoComplete="current-password"
      maxLength={128}
    />
  );
  return (
    <section className="narrow stack">
      <h1>{user.dob ? "Profile and security" : "Complete your profile"}</h1>
      {!user.dob && (
        <p>Confirm your display name and add your date of birth to continue.</p>
      )}
      <form className="panel glass stack" onSubmit={submit("profile")}>
        <ProfileFields user={user} />
        <p>{user.email} · Verified email</p>
        {error.profile && <p role="alert">{error.profile}</p>}
        <button className="primary" disabled={pending}>
          {user.dob ? "Save profile" : "Save and continue"}
        </button>
      </form>
      {user.hasPassword ? (
        <>
          <form className="panel glass stack" onSubmit={submit("password")}>
            <h2>Change password</h2>
            {current}
            <PasswordFields />
            {error.password && <p role="alert">{error.password}</p>}
            <button disabled={pending}>
              {pending ? "Saving…" : "Update password"}
            </button>
          </form>
          <button
            className="danger"
            onClick={() => {
              setError({});
              ask(true);
            }}
          >
            Delete account
          </button>
        </>
      ) : (
        <section className="panel glass stack">
          <h2>Signed in with Google</h2>
          <p>
            You can also set a ConsoleVault password to sign in by email. You’ll
            need it to delete your ConsoleVault profile. Your Google account
            stays separate.
          </p>
          <Link to="/forgot">Set a password by email</Link>
        </section>
      )}
      {deleting && (
        <Dialog
          title="Delete your account?"
          close={() => !pending && ask(false)}
        >
          <form className="stack" onSubmit={submit("delete")}>
            <p>
              This permanently deletes your account, sessions, orders, cart,
              listings, rental requests and activity history. Guest activity on
              this device and support messages stay separate.
            </p>
            {current}
            {error.delete && <p role="alert">{error.delete}</p>}
            <button className="danger" disabled={pending}>
              {pending ? "Deleting…" : "Permanently delete account"}
            </button>
          </form>
        </Dialog>
      )}
    </section>
  );
}
