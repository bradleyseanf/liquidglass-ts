import { attachGlassTabMotion, glassMotion } from "./motion.js";
export { attachGlassTabMotion } from "./motion.js";
import { tabOptics } from "./tab-optics.js";
import { attachGlass, type Material } from "./glass.js";

type Drag = (fraction: number, start: number) => void;
const unit = (n: number) => Math.min(1, Math.max(0, n));
/** Captures a single pointer. Canceled gestures restore the committed value. */
function track(
  el: HTMLElement,
  signal: AbortSignal,
  preview: Drag,
  commit: Drag,
  cancel: () => void,
  bounds = el,
) {
  let pointer: number | null = null;
  let start = 0;
  const opts = { signal };
  const at = (e: PointerEvent) => {
    const r = bounds.getBoundingClientRect();
    return unit((e.clientX - r.left) / r.width);
  };
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== null || e.button !== 0) return;
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      el.dataset.held = "";
      start = at(e);
      preview(start, start);
    },
    opts,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (pointer === e.pointerId) preview(at(e), start);
    },
    opts,
  );
  el.addEventListener(
    "pointerup",
    (e) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      delete el.dataset.held;
      commit(at(e), start);
    },
    opts,
  );
  function cancelPointer(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    if (e.type === "lostpointercapture" && el.hasPointerCapture(e.pointerId)) return;
    pointer = null;
    delete el.dataset.held;
    cancel();
  }
  el.addEventListener("pointercancel", cancelPointer, opts);
  el.addEventListener("lostpointercapture", cancelPointer, opts);
}
function part(parent: HTMLElement, klass: string) {
  const node = document.createElement("span");
  node.className = klass;
  node.setAttribute("aria-hidden", "true");
  parent.append(node);
  return node;
}
// The backing and the lens respond to the same spring. Only the visual layers
// move, keeping hit targets, values and pointer capture stable.
function moveLayers(
  surface: HTMLElement,
  lens: HTMLElement,
  x: number,
  y: number,
) {
  surface.style.translate = x * 0.14 + "px " + y * 0.2 + "px";
  lens.style.translate = x + "px " + y + "px";
}
function binding(
  el: HTMLElement,
  lens: ReturnType<typeof attachGlass>,
  events: AbortController,
  cleanup: () => void,
  backdrop?: ReturnType<typeof attachGlass>,
) {
  return {
    element: el,
    setBackdrop(source?: HTMLElement) {
      backdrop?.setBackdrop(source);
    },
    setMaterial: lens.setMaterial,
    destroy() {
      if (events.signal.aborted) return;
      delete el.dataset.held;
      events.abort();
      cleanup();
      lens.destroy();
      el.remove();
    },
  };
}
export interface GlassTab {
  label: string;
  icon: SVGElement;
}
export function createTabBar(
  tabs: readonly GlassTab[],
  onChange: (index: number) => void,
) {
  if (!tabs.length) throw new Error("Provide at least one tab.");
  const el = document.createElement("nav");
  const events = new AbortController();
  el.className = "lg-tabs";
  el.setAttribute("aria-label", "Sections");
  el.style.setProperty("--count", String(tabs.length));
  const surface = part(el, "lg-surface"),
    thumb = part(el, "lg-selection");
  const items = document.createElement("div");
  items.className = "lg-items";
  const viewport = document.createElement("div");
  viewport.className = "lg-tab-viewport";
  viewport.append(items);
  el.append(viewport);
  const buttons = tabs.map(({ label, icon }, index) => {
    const b = document.createElement("button");
    b.type = "button";
    b.append(icon, document.createTextNode(label));
    items.append(b);
    b.addEventListener(
      "click",
      (e) => {
        if (e.detail === 0) select(index);
      },
      { signal: events.signal },
    );
    return b;
  });
  const selection = tabOptics(items, thumb);
  let material: Partial<Material> = {};
  let index = 0;
  function clearLens() {
    selection.clear();
    viewport.style.clipPath = "";
  }
  function drawLens() {
    selection.draw(material);
    // The clear lens supplies the pixels inside this hole; the original glyphs
    // remain visible outside it. Both rectangles use viewport coordinates.
    const base = viewport.getBoundingClientRect(),
      r = thumb.getBoundingClientRect();
    const x = r.left - base.left,
      y = r.top - base.top,
      right = x + r.width,
      bottom = y + r.height;
    const radius = Math.min(r.width, r.height) / 2;
    const arc = `A${radius} ${radius} 0 0 1`;
    const aperture = [
      `M${x + radius} ${y} H${right - radius}`,
      `${arc} ${right} ${y + radius} V${bottom - radius}`,
      `${arc} ${right - radius} ${bottom} H${x + radius}`,
      `${arc} ${x} ${bottom - radius} V${y + radius}`,
      `${arc} ${x + radius} ${y} Z`,
    ].join(" ");
    viewport.style.clipPath = `path(evenodd, "M0 0H${base.width}V${base.height}H0Z ${aperture}")`;
  }
  function position(n: number) {
    thumb.style.setProperty("--tab", String(n));
    if (el.hasAttribute("data-held")) drawLens();
    else clearLens();
  }
  function select(i: number) {
    index = i;
    position(i);
    buttons.forEach((b, j) =>
      b.setAttribute("aria-current", i === j ? "page" : "false"),
    );
    onChange(i);
  }
  select(0);
  const bar = attachGlass(surface);
  const stopMotion = attachGlassTabMotion(el, thumb, () => {
    if (el.hasAttribute("data-held")) drawLens();
  });
  const count = buttons.length;
  track(
    el,
    events.signal,
    (f) => position(Math.max(0, Math.min(count - 1, f * count - 0.5))),
    (f) => select(Math.min(count - 1, Math.floor(f * count))),
    () => position(index),
    items,
  );
  const bindingResult = binding(
    el,
    bar,
    events,
    () => {
      stopMotion();
      clearLens();
    },
    bar,
  );
  return {
    ...bindingResult,
    setMaterial(m: Partial<Material>) {
      if (events.signal.aborted) return;
      material = { ...material, ...m };
      bar.setMaterial(m);
      if (el.hasAttribute("data-held")) selection.draw(material);
    },
  };
}
export function createGlassSlider(
  label: string,
  value: number,
  onChange: (v: number) => void,
) {
  const el = document.createElement("div");
  const events = new AbortController();
  const opts = { signal: events.signal };
  el.className = "lg-slider";
  const rail = part(el, "lg-rail"),
    thumb = part(el, "lg-knob");
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.value = String(Math.round(unit(value) * 100));
  input.setAttribute("aria-label", label);
  el.append(input);
  function sync() {
    el.style.setProperty("--level", input.value + "%");
    el.style.setProperty("--fraction", String(input.valueAsNumber / 100));
    onChange(input.valueAsNumber / 100);
  }
  input.addEventListener("input", sync, opts);
  let pointer: number | null = null;
  input.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== null || e.button !== 0) return;
      pointer = e.pointerId;
      el.dataset.held = "";
    },
    opts,
  );
  function release(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    delete el.dataset.held;
  }
  input.addEventListener("pointerup", release, opts);
  input.addEventListener("pointercancel", release, opts);
  input.addEventListener("lostpointercapture", release, opts);
  sync();
  const lens = attachGlass(thumb, {}, Infinity, rail, "track");
  const stopMotion = glassMotion(el, 5, (x, y) =>
    moveLayers(rail, thumb, x, y),
  );
  return binding(el, lens, events, stopMotion);
}
export function createGlassSwitch(
  label: string,
  initial: boolean,
  onChange: (checked: boolean) => void,
) {
  const el = document.createElement("button");
  const events = new AbortController();
  el.type = "button";
  el.className = "lg-switch";
  el.setAttribute("role", "switch");
  el.setAttribute("aria-label", label);
  const rail = part(el, "lg-switch-rail");
  const thumb = part(el, "lg-switch-thumb");
  let checked = initial;
  function position(f: number) {
    thumb.style.setProperty("--toggle", String(f));
  }
  function set(v: boolean) {
    checked = v;
    el.setAttribute("aria-checked", String(v));
    position(Number(v));
    onChange(v);
  }
  track(
    el,
    events.signal,
    (f, start) => {
      if (Math.abs(f - start) > 0.1) position(unit((f - 0.24) / 0.52));
    },
    (f, start) => set(Math.abs(f - start) < 0.12 ? !checked : f >= 0.5),
    () => position(Number(checked)),
  );
  el.addEventListener(
    "click",
    (e) => {
      if (e.detail === 0) set(!checked);
    },
    { signal: events.signal },
  );
  set(initial);
  const lens = attachGlass(thumb, {}, Infinity, rail, "track");
  const stopMotion = glassMotion(el, 4, (x, y) =>
    moveLayers(rail, thumb, x, y),
  );
  return binding(el, lens, events, stopMotion);
}
