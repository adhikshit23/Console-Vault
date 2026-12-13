import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { request } from "../utils/api";
import { switchCart, flushCart } from "../store";
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
const signedOut = { user: null, expires: 0, loading: false };
export function AuthProvider({ children }) {
  const [state, set] = useState({ ...signedOut, loading: true });
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const v = ++version.current;
    try {
      const session = await request("session");
      if (v === version.current) await switchCart(session.user?.id);
      if (v === version.current) set({ ...session, loading: false });
    } catch (error) {
      if (v === version.current) set({ ...signedOut, error: error.message });
    }
  }, []);
  const expire = useCallback(() => {
    version.current++;
    switchCart();
    set((s) => ({ ...s, ...signedOut, expired: true }));
  }, []);
  useEffect(() => {
    // The previous demo kept raw passwords in the browser. Never send them to the API.
    try {
      localStorage.removeItem("playboy_users");
      localStorage.removeItem("playboy_current_user");
    } catch {}
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("session-expired", expire);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("session-expired", expire);
    };
  }, [refresh, expire]);
  useEffect(() => {
    if (!state.expires) return;
    const id = setTimeout(expire, Math.max(0, state.expires - Date.now()));
    return () => clearTimeout(id);
  }, [state.expires, expire]);
  const act = useCallback(async (route, values = {}) => {
    await flushCart();
    const response = await request(route, values);
    if ("user" in response) {
      version.current++;
      await switchCart(response.user?.id);
      set((s) => ({
        ...s,
        ...response,
        ended: route === "logout" || route === "delete",
        expired: false,
        error: null,
        loading: false,
      }));
    }
    return response;
  }, []);
  const value = useMemo(
    () => ({ ...state, act, refresh }),
    [state, act, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
