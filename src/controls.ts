import { glassMotion } from "./motion.js";
import { tabOptics } from "./tab-optics.js";
import { attachGlass, type Material } from "./glass.js";

type Drag = (fraction: number) => void;
const unit = (n: number) => Math.min(1, Math.max(0, n));
/** Captures a single pointer. Canceled gestures restore the committed value. */
function track(
  el: HTMLElement,
  preview: Drag,
  commit: Drag,
  cancel: () => void,
) {
  let pointer: number | null = null;
  const events = new AbortController(),
    opts = { signal: events.signal };
  const at = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return unit((e.clientX - r.left) / r.width);
  };
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== null || e.button !== 0) return;
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      el.dataset.held = "";
      preview(at(e));
    },
    opts,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (pointer === e.pointerId) preview(at(e));
    },
    opts,
  );
  el.addEventListener(
    "pointerup",
    (e) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      delete el.dataset.held;
      commit(at(e));
    },
    opts,
  );
  el.addEventListener(
    "lostpointercapture",
    () => {
      if (pointer !== null) {
        pointer = null;
        delete el.dataset.held;
        cancel();
      }
    },
    opts,
  );
  return () => events.abort();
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
  parts: HTMLElement[],
  lenses: ReturnType<typeof attachGlass>[],
  cleanup: () => void,
  backdrop?: ReturnType<typeof attachGlass>,
) {
  return {
    element: el,
    setBackdrop(source?: HTMLElement) {
      backdrop?.setBackdrop(source);
    },
    setMaterial(m: Partial<Material>) {
      lenses.forEach((l) => l.setMaterial(m));
    },
    destroy() {
      cleanup();
      lenses.forEach((l) => l.destroy());
      parts.forEach((p) => p.remove());
      el.remove();
    },
  };
}
export interface GlassTab {
  label: string;
  icon: SVGElement;
}
export function createTabBar(
  tabs: GlassTab[],
  onChange: (index: number) => void,
) {
  if (!tabs.length) throw new Error("Provide at least one tab.");
  const el = document.createElement("nav");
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
    b.onclick = (e) => {
      if (e.detail === 0) select(index);
    };
    return b;
  });
  const bar = attachGlass(surface);
  const selection = tabOptics(items, thumb);
  let material: Partial<Material> = {};
  let index = 0;
  function clearLens() {
    selection.clear();
    viewport.style.clipPath = "";
  }
  function cutAperture() {
    // The clear lens supplies the pixels inside this hole; the original glyphs
    // remain visible outside it. Both rectangles use viewport coordinates.
    const base = viewport.getBoundingClientRect(),
      r = thumb.getBoundingClientRect();
    const x = r.left - base.left,
      y = r.top - base.top,
      right = x + r.width,
      bottom = y + r.height;
    const a = Math.min(r.width, r.height) / 2;
    viewport.style.clipPath =
      'path(evenodd,"M0 0H' +
      base.width +
      "V" +
      base.height +
      "H0Z M" +
      (x + a) +
      " " +
      y +
      "H" +
      (right - a) +
      "A" +
      a +
      " " +
      a +
      " 0 0 1 " +
      right +
      " " +
      (y + a) +
      "V" +
      (bottom - a) +
      "A" +
      a +
      " " +
      a +
      " 0 0 1 " +
      (right - a) +
      " " +
      bottom +
      "H" +
      (x + a) +
      "A" +
      a +
      " " +
      a +
      " 0 0 1 " +
      x +
      " " +
      (bottom - a) +
      "V" +
      (y + a) +
      "A" +
      a +
      " " +
      a +
      " 0 0 1 " +
      (x + a) +
      " " +
      y +
      'Z")';
  }
  const stopNavMotion = glassMotion(el, 8, (x, y) => {
    thumb.style.translate = x || y ? x + "px " + y + "px" : "";
    if (el.hasAttribute("data-held")) {
      cutAperture();
      selection.draw(material);
    }
  });
  function position(n: number) {
    thumb.style.setProperty("--tab", String(n));
    if (el.hasAttribute("data-held")) {
      selection.draw(material);
      cutAperture();
    } else {
      clearLens();
    }
  }
  function select(i: number) {
    index = i;
    position(i);
    buttons.forEach((b, j) =>
      b.setAttribute("aria-current", i === j ? "page" : "false"),
    );
    onChange(i);
  }
  const stop = track(
    el,
    (f) =>
      position(Math.max(0, Math.min(tabs.length - 1, f * tabs.length - 0.5))),
    (f) => select(Math.min(tabs.length - 1, Math.floor(f * tabs.length))),
    () => position(index),
  );
  select(0);
  const bindingResult = binding(
    el,
    [],
    [bar],
    () => {
      stopNavMotion();
      clearLens();
      stop();
    },
    bar,
  );
  return {
    ...bindingResult,
    setMaterial(m: Partial<Material>) {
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
  input.oninput = sync;
  input.onpointerdown = () => (el.dataset.held = "");
  input.onpointerup =
    input.onpointercancel =
    input.onlostpointercapture =
      () => {
        delete el.dataset.held;
      };
  sync();
  const lens = attachGlass(thumb, {}, Infinity, rail, "track");
  const stopMotion = glassMotion(el, 5, (x, y) =>
    moveLayers(rail, thumb, x, y),
  );
  return binding(el, [rail, thumb], [lens], stopMotion);
}
export function createGlassSwitch(
  label: string,
  initial: boolean,
  onChange: (checked: boolean) => void,
) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "lg-switch";
  el.setAttribute("role", "switch");
  el.setAttribute("aria-label", label);
  const rail = part(el, "lg-switch-rail");
  const thumb = part(el, "lg-switch-thumb");
  let checked = initial,
    start = 0;
  function set(v: boolean) {
    checked = v;
    el.setAttribute("aria-checked", String(v));
    thumb.style.setProperty("--toggle", v ? "1" : "0");
    onChange(v);
  }
  let first = true;
  const stop = track(
    el,
    (f) => {
      if (first) {
        start = f;
        first = false;
      }
      if (Math.abs(f - start) > 0.1)
        thumb.style.setProperty("--toggle", String(unit((f - 0.24) / 0.52)));
    },
    (f) => {
      first = true;
      set(Math.abs(f - start) < 0.12 ? !checked : f >= 0.5);
    },
    () => {
      first = true;
      set(checked);
    },
  );
  el.onclick = (e) => {
    if (e.detail === 0) set(!checked);
  };
  set(initial);
  const lens = attachGlass(thumb, {}, Infinity, rail, "track");
  const stopMotion = glassMotion(el, 4, (x, y) =>
    moveLayers(rail, thumb, x, y),
  );
  return binding(el, [], [lens], () => {
    stopMotion();
    stop();
  });
}
