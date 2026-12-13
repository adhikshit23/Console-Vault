import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useUI } from "../context/UIContext";
import { installWheelScrolling } from "../utils/wheelScroll";

export function focusPageStart() {
  document.getElementById("content")?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, left: 0 });
}

export default function PageScroll() {
  const { pathname } = useLocation();
  const { consent, overlay } = useUI();
  const [visible, setVisible] = useState(false);
  useEffect(installWheelScrolling, [pathname]);
  useEffect(() => {
    let shown = false;
    const update = () => {
      const next = window.scrollY > Math.max(480, window.innerHeight * 0.8);
      if (shown !== next) {
        shown = next;
        setVisible(next);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  if (!visible || !consent || overlay) return null;
  return (
    <button
      className="glass icon pageTop"
      aria-label="Back to top"
      title="Back to top"
      onClick={focusPageStart}
    >
      <ArrowUp />
    </button>
  );
}
