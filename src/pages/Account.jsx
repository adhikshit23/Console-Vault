import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
export function Logout() {
  const { act } = useAuth(),
    { showMessage, close } = useUI(),
    navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await act("logout");
          close();
          navigate("/", { replace: true });
          showMessage("Signed out.");
        } catch (error) {
          close();
          showMessage(error.message, "error");
          setBusy(false);
        }
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
export default function Account() {
  const { user } = useAuth();
  return (
    <section className="glass panel stack narrow">
      <span className="eyebrow">Your account</span>
      <h1>{user.name}</h1>
      <p>{user.email} · Verified</p>
      <Link className="button primary" to="/orders">
        My orders
      </Link>
      <Link className="button" to="/settings">
        Profile and security
      </Link>
      <Link className="button" to="/history">
        Cart history
      </Link>
      <Link className="button" to="/history?tab=listings">
        Listing history
      </Link>
      <Link className="button" to="/history?tab=rentals">
        Listed rentals
      </Link>
      <Link className="button" to="/history?tab=requests">
        My requests
      </Link>
      <Logout />
    </section>
  );
}
