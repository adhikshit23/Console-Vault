import { useRef, useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function RequireAuth({ children }) {
  const { loading, user, error, refresh, ended } = useAuth();
  const location = useLocation();
  const hadSession = useRef(false);
  useEffect(() => {
    if (user) hadSession.current = true;
  }, [user]);
  if (loading) return <p role="status">Checking session…</p>;
  if (error)
    return (
      <div className="glass panel stack">
        <p role="alert">{error}</p>
        <button onClick={refresh}>Retry</button>
      </div>
    );
  if (ended && hadSession.current) return <Navigate to="/" replace />;
  // Google supplies a verified identity, but no birth date. Also finish
  // profiles created before the date-of-birth migration.
  if (user && !user.dob && location.pathname !== "/settings")
    return (
      <Navigate
        to="/settings"
        state={{ completeProfile: location.pathname + location.search }}
        replace
      />
    );
  return user ? (
    <div key={user.id}>{children}</div>
  ) : (
    <Navigate
      to="/login"
      state={{ from: location.pathname + location.search }}
      replace
    />
  );
}
