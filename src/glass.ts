import { mirrorBackdrop } from "./html-backdrop.js";
/** Coordinates use the same logical pixel space as the displayed source. */
export interface Lens {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}
export interface Material {
  refraction: number;
  depth: number;
  highlight: number;
  /** A CSS color, such as "#000000" for smoked glass. */
  tint?: string;
  /** Tint strength from 0 to 1. A supplied color defaults to 0.25. */
  tintOpacity?: number;
}
export const defaultMaterial: Material = {
  refraction: 0.72,
  depth: 0.65,
  highlight: 0.8,
};
const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));

function geometry(lens: Lens, options: Partial<Material>) {
  const w = Math.max(1, Math.round(lens.width)),
    h = Math.max(1, Math.round(lens.height));
  const radius = clamp(lens.radius, Math.min(w, h) / 2);
  const bend = clamp(options.refraction ?? defaultMaterial.refraction, 1);
  const depth = clamp(options.depth ?? defaultMaterial.depth, 1);
  const light = clamp(options.highlight ?? defaultMaterial.highlight, 1);
  return { w, h, radius, bend, depth, light };
}

function displacement(
  { w, h, radius, bend, depth, light }: ReturnType<typeof geometry>,
  track = false,
  tab = false,
) {
  const map = new Float32Array(w * h * 3);
  const bevel = Math.min(w, h) * (0.055 + 0.19 * depth);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2,
        dy = y + 0.5 - h / 2;
      const qx = Math.abs(dx) - w / 2 + radius,
        qy = Math.abs(dy) - h / 2 + radius;
      const a = Math.max(qx, 0),
        b = Math.max(qy, 0),
        len = Math.hypot(a, b);
      const inside = radius - len - Math.min(Math.max(qx, qy), 0);
      const nx = Math.sign(dx) * (len ? a / len : Number(qx >= qy));
      const ny = Math.sign(dy) * (len ? b / len : Number(qy > qx));
      const rim = clamp(1 - inside / bevel, 1);
      const offset =
        bend * bevel * 1.6 * (1 - Math.sqrt(Math.max(0, 1 - rim * rim)));
      const i = (y * w + x) * 3;
      // A pressed thumb has a broad, nearly flat face. Its raised bevel
      // compresses the track and turns the image back at grazing angles.
      const zoom = (track ? -0.42 : 0.32) * bend * depth;
      const deflection = track ? offset * 0.52 : offset;
      map[i] = clamp(x - dx * zoom - nx * deflection, w - 1);
      map[i + 1] = clamp(y - dy * zoom - ny * deflection, h - 1);
      if (tab) {
        const t = dx / (w / 2);
        // A smooth shoulder gathers neighboring glyphs toward the center.
        // Its derivative stays positive, so lettering never smears into a strip.
        map[i] = clamp(
          x +
            (0.68 * bend * depth * (w / 2) * Math.sin(Math.PI * t)) / Math.PI -
            nx * offset * 0.22,
          w - 1,
        );
        map[i + 1] = clamp(
          y - dy * 0.18 * bend * depth - ny * offset * 0.34,
          h - 1,
        );
      }
      // Grazing light concentrates on two narrow, opposing arcs.
      const incidence = -nx * 0.55 - ny * 0.84;
      const edge = Math.exp(-Math.max(inside, 0) / 1.25);
      map[i + 2] =
        light *
        edge *
        (0.56 * Math.max(0, incidence) ** 2 +
          0.28 * Math.max(0, -incidence) ** 5 -
          0.16);
    }
  return map;
}

/** Draw one lens above a live, origin-clean source. Call draw after content or position changes. */
export class LiquidGlass {
  readonly canvas = document.createElement("canvas");
  private readonly patch = document.createElement("canvas");
  private readonly reader = this.patch.getContext("2d", {
    willReadFrequently: true,
  })!;
  private readonly ctx = this.canvas.getContext("2d")!;
  private key = "";
  private map = new Float32Array();
  private output?: ImageData;

  draw(
    source: HTMLCanvasElement,
    logicalWidth: number,
    logicalHeight: number,
    lens: Lens,
    options: Partial<Material> = {},
    profile: "lens" | "tab" = "lens",
  ) {
    if (
      logicalWidth <= 0 ||
      logicalHeight <= 0 ||
      !source.width ||
      !source.height
    )
      return;
    const shape = geometry(lens, options);
    const { w, h, radius, bend, depth, light } = shape;
    const key = [w, h, radius, bend, depth, light, profile].join(",");
    if (this.key !== key) {
      const map = displacement(shape, false, profile === "tab");
      const output = this.ctx.createImageData(w, h);
      this.canvas.width = this.patch.width = w;
      this.canvas.height = this.patch.height = h;
      this.map = map;
      this.output = output;
      this.key = key;
    }
    const sx = source.width / logicalWidth,
      sy = source.height / logicalHeight;
    this.reader.clearRect(0, 0, w, h);
    this.reader.drawImage(
      source,
      lens.x * sx,
      lens.y * sy,
      lens.width * sx,
      lens.height * sy,
      0,
      0,
      w,
      h,
    );
    const input = this.reader.getImageData(0, 0, w, h).data,
      output = this.output!,
      pixels = output.data;
    for (let p = 0; p < w * h; p++) {
      const u = this.map[p * 3],
        v = this.map[p * 3 + 1],
        tint = this.map[p * 3 + 2];
      const x = Math.floor(u),
        y = Math.floor(v),
        fx = u - x,
        fy = v - y;
      const tl = (y * w + x) * 4,
        tr = tl + (x < w - 1 ? 4 : 0),
        step = y < h - 1 ? w * 4 : 0;
      for (let c = 0; c < 4; c++) {
        let i = tl + c,
          j = tr + c;
        // Chromatic separation is subpixel in the face and strongest at the bevel.
        let blend = fx;
        if (profile === "tab" && (c === 0 || c === 2)) {
          const shift =
            Math.max(-2, Math.min(2, (u - (p % w)) * 0.09)) *
            (c === 0 ? 1 : -1);
          const shifted = clamp(u + shift, w - 1),
            column = Math.floor(shifted);
          i = (y * w + column) * 4 + c;
          j = i + (column < w - 1 ? 4 : 0);
          blend = shifted - column;
        }
        const top = input[i] + (input[j] - input[i]) * blend;
        const bottom =
          input[i + step] + (input[j + step] - input[i + step]) * blend;
        const sample = top + (bottom - top) * fy;
        pixels[p * 4 + c] =
          c === 3 ? sample : sample + (tint > 0 ? 255 - sample : sample) * tint;
      }
    }
    this.ctx.putImageData(output, 0, 0);
    if (options.tint && options.tintOpacity !== 0) {
      this.ctx.globalAlpha = clamp(options.tintOpacity ?? 0.25, 1);
      this.ctx.fillStyle = "transparent";
      this.ctx.fillStyle = options.tint;
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.globalAlpha = 1;
    }
    Object.assign(this.canvas.style, {
      width: lens.width + "px",
      height: lens.height + "px",
      borderRadius: radius + "px",
      position: "absolute",
      left: lens.x + "px",
      top: lens.y + "px",
      boxShadow: "0 2px 5px #10182020",
    });
  }
}

/** Live DOM backdrop mode for browsers that composite SVG backdrop filters.
 * Mount a dedicated overlay element and position it using ordinary CSS. */
export function attachGlass(
  element: HTMLElement,
  initial: Partial<Material> = {},
  radius = Infinity,
  source?: HTMLElement,
  profile: "lens" | "track" = "lens",
) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"),
    filter = document.createElementNS(ns, "filter");
  const image = document.createElementNS(ns, "feImage"),
    warp = document.createElementNS(ns, "feDisplacementMap");
  const id =
    "glass-" +
    Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) =>
      n.toString(36),
    ).join("-");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
  filter.id = id;
  filter.setAttribute("filterUnits", "userSpaceOnUse");
  filter.setAttribute("color-interpolation-filters", "sRGB");
  for (const node of [filter, image]) {
    node.setAttribute("x", "0");
    node.setAttribute("y", "0");
  }
  image.setAttribute("result", "offsets");
  image.setAttribute("preserveAspectRatio", "none");
  warp.setAttribute("in", "SourceGraphic");
  warp.setAttribute("in2", "offsets");
  warp.setAttribute("xChannelSelector", "R");
  warp.setAttribute("yChannelSelector", "G");
  filter.append(image, warp);
  svg.append(filter);
  function rememberStyle(property: string) {
    const value = element.style.getPropertyValue(property);
    const priority = element.style.getPropertyPriority(property);
    return () => element.style.setProperty(property, value, priority);
  }
  const corners = [
    "border-top-left-radius",
    "border-top-right-radius",
    "border-bottom-right-radius",
    "border-bottom-left-radius",
  ];
  const declared = Array.from(element.style);
  // A var() shorthand can serialize only as a shorthand. With an individual
  // override, leave any corner whose original expression CSSOM hides untouched.
  const radii =
    element.style.borderRadius || !corners.some((p) => declared.includes(p))
      ? ["border-radius"]
      : corners.filter((p) => !declared.includes(p) || element.style.getPropertyValue(p));
  const restoreStyles = [
    "backdrop-filter",
    ...radii,
    "box-shadow",
    "--lg-glass-tint",
  ].map(rememberStyle);
  let destroyed = false;
  let stopMirror: (() => void) | undefined,
    restoreIsolation: (() => void) | undefined,
    activeSource: HTMLElement | undefined;
  function setBackdrop(next?: HTMLElement) {
    if (destroyed || activeSource === next) return;
    if (next && (next.contains(element) || element.contains(next)))
      throw new Error("The backdrop and lens must be separate layers.");
    const nextMirror =
      next &&
      (navigator.vendor !== "Google Inc." ||
        !CSS.supports("backdrop-filter", "url(#" + id + ")"))
        ? mirrorBackdrop(element, next, id)
        : undefined;
    try {
      update(Boolean(nextMirror));
    } catch (error) {
      nextMirror?.();
      throw error;
    }
    stopMirror?.();
    stopMirror = nextMirror;
    activeSource = next;
    if (nextMirror) {
      restoreIsolation ??= rememberStyle("isolation");
      element.style.isolation = "isolate";
    } else {
      restoreIsolation?.();
      restoreIsolation = undefined;
    }
  }
  let options = { ...initial };
  let lastKey = "";
  function updateFilter(shape: ReturnType<typeof geometry>) {
    const { w, h } = shape;
    const key = [w, h, shape.radius, shape.bend, shape.depth].join(",");
    if (lastKey === key) return;
    const map = displacement(shape, profile === "track"),
      scratch = document.createElement("canvas");
    scratch.width = w;
    scratch.height = h;
    const c = scratch.getContext("2d")!,
      pixels = c.createImageData(w, h);
    let peak = 1;
    for (let i = 0; i < w * h; i++)
      peak = Math.max(
        peak,
        Math.abs(map[i * 3] - (i % w)),
        Math.abs(map[i * 3 + 1] - Math.floor(i / w)),
      );
    for (let i = 0; i < w * h; i++) {
      pixels.data[i * 4] = 127.5 + ((map[i * 3] - (i % w)) * 127.5) / peak;
      pixels.data[i * 4 + 1] =
        127.5 + ((map[i * 3 + 1] - Math.floor(i / w)) * 127.5) / peak;
      pixels.data[i * 4 + 3] = 255;
    }
    c.putImageData(pixels, 0, 0);
    const url = scratch.toDataURL();
    for (const node of [filter, image]) {
      node.setAttribute("width", String(w));
      node.setAttribute("height", String(h));
    }
    image.setAttribute("href", url);
    warp.setAttribute("scale", String(2 * peak));
    lastKey = key;
  }
  function update(mirrored = Boolean(stopMirror)) {
    if (destroyed) return;
    const w = element.offsetWidth,
      h = element.offsetHeight;
    if (!w || !h) return;
    const shape = geometry(
      { x: 0, y: 0, width: w, height: h, radius },
      options,
    );
    updateFilter(shape);
    const opacity = clamp(options.tintOpacity ?? 0.25, 1);
    const tint =
      options.tint && opacity && CSS.supports("color", options.tint)
        ? `color-mix(in srgb, ${options.tint} ${opacity * 100}%, transparent)`
        : "transparent";
    element.style.setProperty("--lg-glass-tint", tint);
    const fill = mirrored ? "" : ", inset 0 0 0 100vmax var(--lg-glass-tint)";
    element.style.boxShadow = `inset .5px 1px 1px rgba(255,255,255,${shape.light * 0.62}), inset -.6px -.8px .8px rgba(16,30,42,${shape.light * 0.3}), var(--lg-shadow,0 2px 5px #10182019)${fill}`;
    element.style.backdropFilter = mirrored ? "none" : "url(#" + id + ")";
    for (const property of radii)
      element.style.setProperty(property, shape.radius + "px");
  }
  const observer = new ResizeObserver(() => update());
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    observer.disconnect();
    stopMirror?.();
    restoreIsolation?.();
    activeSource = undefined;
    stopMirror = undefined;
    restoreIsolation = undefined;
    svg.remove();
    restoreStyles.forEach((restore) => restore());
  }
  try {
    document.body.append(svg);
    if (source) setBackdrop(source);
    else update();
    observer.observe(element);
  } catch (error) {
    destroy();
    throw error;
  }
  return {
    setBackdrop,
    setMaterial(changes: Partial<Material>) {
      if (destroyed) return;
      options = { ...options, ...changes };
      update();
    },
    destroy,
  };
}
