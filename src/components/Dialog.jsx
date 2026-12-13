import { useLayoutEffect, useRef, useId } from "react";
import { X } from "lucide-react";
export default function Dialog({ title, close, children, side = false }) {
  const ref = useRef(null),
    id = useId();
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector('input[type="search"]')?.focus({ preventScroll: true });
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"glass dialog" + (side ? " side" : "")}
      aria-labelledby={id}
      onKeyDown={(event) => {
        // Search fields can consume Escape before native dialog cancellation.
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          close();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target !== ref.current) return;
        const { left, right, top, bottom } =
          ref.current.getBoundingClientRect();
        if (
          event.clientX < left ||
          event.clientX > right ||
          event.clientY < top ||
          event.clientY > bottom
        )
          close();
      }}
    >
      <div className="between">
        <h2 id={id}>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
