// A critically damped spring keeps its velocity between wheel steps and comes
// to rest without bouncing. Elapsed time keeps the feel consistent at 60/120 Hz.
const rate = 22;

export function installWheelScrolling() {
  const media = window.matchMedia(
    "(prefers-reduced-motion: no-preference) and (pointer: fine)",
  );
  let scroller, position, target, velocity, lastTime;
  let frame = 0,
    nativeUntil = 0;

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    scroller = null;
  }

  // Allow an anchor, focus change or scrollbar drag to take over. Browsers can
  // round fractional scroll positions, especially at non-default zoom levels.
  function interrupted() {
    return !scroller.isConnected || Math.abs(scroller.scrollTop - position) > 1;
  }

  function move(now) {
    if (interrupted()) return stop();
    const dt = Math.min(0.1, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    const offset = position - target;
    const decay = Math.exp(-rate * dt);
    const impulse = (velocity + rate * offset) * dt;
    position = target + (offset + impulse) * decay;
    velocity = (velocity - rate * impulse) * decay;

    const done = Math.abs(position - target) < 0.5;
    scroller.scrollTo({ top: done ? target : position, behavior: "instant" });
    if (done) stop();
    else frame = requestAnimationFrame(move);
  }

  function wheel(event) {
    const { deltaMode, deltaY, deltaX } = event;
    if (
      !event.cancelable ||
      event.defaultPrevented ||
      !deltaY ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.target.closest?.(
        "textarea, select, input, [contenteditable], .leaflet-container",
      )
    )
      return stop();

    const now = performance.now();
    // Keep the whole precision gesture native, even if some of its later
    // samples happen to look like a large vertical mouse-wheel step.
    const lines = deltaMode === WheelEvent.DOM_DELTA_LINE;
    if (
      deltaX ||
      (!lines &&
        (deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
          Math.abs(deltaY) < 48 ||
          !Number.isInteger(deltaY)))
    ) {
      nativeUntil = now + 180;
      return stop();
    }
    if (!lines && now < nativeUntil) {
      nativeUntil = now + 180;
      return stop();
    }

    const area =
      event.target.closest?.(".searchResults, dialog[open]") ??
      document.scrollingElement;
    if (
      !area ||
      (area === document.scrollingElement &&
        document.body.style.overflow === "hidden")
    )
      return stop();
    const step = lines ? deltaY * 18 : deltaY;
    const limit = area.scrollHeight - area.clientHeight;
    if (area !== scroller || interrupted() || (target - position) * step < 0) {
      stop();
      scroller = area;
      position = target = area.scrollTop;
      velocity = 0;
      lastTime = now;
    }

    // Retarget the existing frame loop. Reversing direction drops any queued
    // distance immediately, so the wheel never fights the user.
    target = Math.min(limit, Math.max(0, target + step));
    if (position === target) return stop();
    event.preventDefault();
    if (!frame) frame = requestAnimationFrame(move);
  }

  function sync() {
    stop();
    window.removeEventListener("wheel", wheel);
    if (media.matches)
      window.addEventListener("wheel", wheel, { passive: false });
  }
  const interrupts = [
    "keydown",
    "pointerdown",
    "touchstart",
    "popstate",
    "blur",
  ];
  for (const type of interrupts)
    window.addEventListener(type, stop, { passive: true });
  media.addEventListener("change", sync);
  sync();
  return () => {
    stop();
    media.removeEventListener("change", sync);
    window.removeEventListener("wheel", wheel);
    for (const type of interrupts) window.removeEventListener(type, stop);
  };
}
