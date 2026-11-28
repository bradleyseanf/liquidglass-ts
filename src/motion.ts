// A bounded spring lifts the lens during a horizontal drag and trails lateral
// acceleration. Positions are CSS pixels and velocities are pixels per second.
export function glassMotion(
  target: HTMLElement,
  travel: number,
  paint: (x: number, y: number) => void,
) {
  const listeners = new AbortController(),
    options = { signal: listeners.signal, passive: true };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const bound = (n: number, limit: number) =>
    Math.min(limit, Math.max(-limit, n));
  let pointer: number | null = null,
    anchorX = 0,
    dragging = false,
    lastX = 0,
    lift = 0;
  let x = 0,
    y = 0,
    vx = 0,
    vy = 0,
    frame = 0,
    lastTime = 0;
  function reset() {
    cancelAnimationFrame(frame);
    frame = lastTime = 0;
    x = y = vx = vy = lift = 0;
    pointer = null;
    paint(0, 0);
  }
  function step(now: number) {
    frame = 0;
    if (reduced.matches) {
      reset();
      return;
    }
    let dt = Math.min(0.04, (now - lastTime) / 1000);
    lastTime = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 120);
      vx += (-480 * x - 22 * vx) * h;
      vy += (440 * (lift - y) - 14 * vy) * h;
      x += vx * h;
      y += vy * h;
      dt -= h;
    }
    if (
      Math.abs(x) + Math.abs(y - lift) < 0.025 &&
      Math.abs(vx) + Math.abs(vy) < 0.6
    ) {
      x = vx = vy = 0;
      y = lift;
      paint(0, y);
      lastTime = 0;
      return;
    }
    paint(x, y);
    frame = requestAnimationFrame(step);
  }
  function wake() {
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
  target.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== null || e.button !== 0 || reduced.matches) return;
      pointer = e.pointerId;
      lastX = e.clientX;
      anchorX = lastX;
      dragging = false;
      lift = -travel * 0.18;
      vy -= travel * 10;
      wake();
    },
    options,
  );
  target.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer) return;
      if (!dragging && Math.abs(e.clientX - anchorX) < 4) return;
      dragging = true;
      const dx = bound(e.clientX - lastX, travel * 3);
      lastX = e.clientX;
      vx = bound(vx - dx * 6, travel * 19);
      // Couple lateral acceleration into a damped vertical rebound. A reversal
      // changes the impulse immediately, even within a single tab or short rail.
      vy = bound(vy + dx * 3, travel * 16);
      wake();
    },
    options,
  );
  function release(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (e.type === "lostpointercapture" && target.hasPointerCapture(e.pointerId)) return;
    pointer = null;
    lift = 0;
    wake();
  }
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    target.addEventListener(type, release, options);
  window.addEventListener("pointerup", release, options);
  window.addEventListener("pointercancel", release, options);
  window.addEventListener("blur", reset, { signal: listeners.signal });
  reduced.addEventListener("change", reset, { signal: listeners.signal });
  return () => {
    listeners.abort();
    reset();
  };
}

/** Bind the default tab spring to an existing navbar and its visual thumb.
 * Pass a dedicated visual layer: this owns its inline translate until cleanup.
 * onFrame can redraw refraction and its aperture from the translated bounds.
 * This does not change selection, capture the pointer, or trigger navigation.
 */
export function attachGlassTabMotion(
  navbar: HTMLElement,
  thumb: HTMLElement,
  onFrame?: () => void,
) {
  const previous = thumb.style.getPropertyValue("translate");
  const priority = thumb.style.getPropertyPriority("translate");
  const stop = glassMotion(navbar, 8, (x, y) => {
    thumb.style.translate = x || y ? x + "px " + y + "px" : "";
    onFrame?.();
  });
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    stop();
    thumb.style.setProperty("translate", previous, priority);
  };
}
