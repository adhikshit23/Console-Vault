import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CircleCheck, TriangleAlert, X } from "lucide-react";
import { read, write } from "../utils/storage";
const UIContext = createContext(null);
export const useUI = () => useContext(UIContext);
export function UIProvider({ children }) {
  const [overlay, open] = useState(null),
    [toast, setToast] = useState(null);
  const [consent, setConsent] = useState(() => {
    const value = read("cv_preferences", null);
    return ["essential", "allow"].includes(value) ? value : null;
  });
  const [theme, setTheme] = useState(() =>
    consent === "allow" && read("cv_theme") === "light" ? "light" : "dark",
  );
  const timer = useRef();
  const showMessage = useCallback((text, type = "success") => {
    clearTimeout(timer.current);
    setToast({ text, type });
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  const close = useCallback(() => open(null), []);
  useEffect(() => {
    function warn() {
      showMessage(
        "Storage is unavailable. Your cart will only last in this tab.",
        "error",
      );
    }
    const syncError = (event) => showMessage(event.detail, "error");
    window.addEventListener("cart-sync-error", syncError);
    window.addEventListener("storage-unavailable", warn);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("cart-sync-error", syncError);
      window.removeEventListener("storage-unavailable", warn);
    };
  }, [showMessage]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (consent === "allow") write("cv_theme", theme);
  }, [theme, consent]);
  const choose = useCallback((value) => {
    if (value) write("cv_preferences", value);
    if (value === "essential")
      try {
        localStorage.removeItem("cv_theme");
      } catch {}
    setConsent(value);
  }, []);
  const value = useMemo(
    () => ({
      overlay,
      open,
      close,
      showMessage,
      theme,
      setTheme,
      consent,
      choose,
    }),
    [overlay, close, showMessage, theme, consent, choose],
  );
  return (
    <UIContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite">
        {toast && (
          <div className={"glass toast " + toast.type}>
            {toast.type === "error" ? <TriangleAlert /> : <CircleCheck />}
            {toast.text}
            <button
              className="icon"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
            >
              <X />
            </button>
          </div>
        )}
      </div>
    </UIContext.Provider>
  );
}
