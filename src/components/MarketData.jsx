import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { request } from "../utils/api";

// Never attribute another browser user's guest listings or requests to a new account.
export default function MarketData({ view: View }) {
  const { user, loading } = useAuth();
  const [state, set] = useState(null);
  const [attempt, retry] = useState(0);
  const accountId = user?.id;
  useEffect(() => {
    if (!accountId) {
      set(null);
      return;
    }
    const controller = new AbortController();
    set(null);
    request("market?accountId=" + accountId, null, controller.signal)
      .then((market) => set({ accountId, market }))
      .catch((error) => {
        if (!controller.signal.aborted)
          set({ accountId, error: error.message });
      });
    return () => controller.abort();
  }, [accountId, attempt]);
  if (loading || (accountId && state?.accountId !== accountId))
    return (
      <p className="section" role="status">
        Loading listings…
      </p>
    );
  if (accountId && state?.error)
    return (
      <div className="glass panel stack narrow" role="alert">
        {state.error}
        <button onClick={() => retry(attempt + 1)}>Retry</button>
      </div>
    );
  return (
    <View
      key={accountId || "guest"}
      accountId={accountId}
      market={accountId ? state.market : null}
    />
  );
}
