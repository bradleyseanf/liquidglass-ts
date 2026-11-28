import { LiquidGlass } from "../src/glass.js";
import {
  createGlassSwitch,
  createGlassSlider,
  createTabBar,
} from "../src/controls.js";

const get = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const scene = get("scene"),
  back = get<HTMLCanvasElement>("back"),
  handle = get("bubble"),
  glass = new LiquidGlass();
scene.insertBefore(glass.canvas, handle);
glass.canvas.style.pointerEvents = "none";
const ctx = back.getContext("2d")!;
let u = 0.16,
  v = 0.5,
  refraction = 0.85;
const tint = get<HTMLInputElement>("tint");
const strength = get<HTMLInputElement>("tint-strength");
const material = () => ({
  refraction,
  depth: 1,
  highlight: 0.9,
  tint: tint.value,
  tintOpacity: strength.valueAsNumber / 100,
});
function draw() {
  const w = scene.clientWidth,
    h = scene.clientHeight,
    d = Math.round(Math.min(136, w * 0.22, h * 0.43));
  const x = u * (w - d),
    y = v * (h - d);
  glass.draw(
    back,
    w,
    h,
    { x, y, width: d, height: d, radius: d / 2 },
    material(),
  );
  Object.assign(handle.style, {
    left: x + "px",
    top: y + "px",
    width: d + "px",
    height: d + "px",
  });
}
function backdrop() {
  const w = scene.clientWidth,
    h = scene.clientHeight,
    dpr = Math.min(devicePixelRatio, 2);
  back.width = Math.round(w * dpr);
  back.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0e2529");
  bg.addColorStop(0.57, "#164641");
  bg.addColorStop(1, "#101e22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * 0.96, h * 0.68);
  ctx.rotate(-0.49);
  for (let i = 0; i < 95; i++) {
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      w * (0.21 + i * 0.004),
      h * (0.63 + i * 0.009),
      0,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = i % 9 === 0 ? "#d5b179" : "rgba(160,208,185,.32)";
    ctx.lineWidth = i % 9 === 0 ? 2 : 1;
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = "750 " + w * 0.128 + "px system-ui";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f4f4e9";
  ctx.fillText("liquidglass-ts", w * 0.06, h * 0.51, w * 0.88);
  draw();
}
let drag: { id: number; x: number; y: number } | null = null;
handle.onpointerdown = (e) => {
  const b = handle.getBoundingClientRect();
  drag = { id: e.pointerId, x: e.clientX - b.x, y: e.clientY - b.y };
  handle.setPointerCapture(e.pointerId);
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
handle.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  const b = scene.getBoundingClientRect();
  u = clamp((e.clientX - b.x - drag.x) / (b.width - handle.offsetWidth));
  v = clamp((e.clientY - b.y - drag.y) / (b.height - handle.offsetHeight));
  draw();
};
handle.onlostpointercapture = () => (drag = null);
handle.onkeydown = (e) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
    return;
  e.preventDefault();
  u = clamp(
    u + (e.key === "ArrowLeft" ? -0.025 : e.key === "ArrowRight" ? 0.025 : 0),
  );
  v = clamp(
    v + (e.key === "ArrowUp" ? -0.04 : e.key === "ArrowDown" ? 0.04 : 0),
  );
  draw();
};
const labels = ["Library", "Favorites", "Albums"],
  paths = [
    "M3 3h15v3H6v13H3zm5 5h14v14H8z",
    "M12 22 3 13C-3 6 5-1 12 6c7-7 15 0 9 7z",
    "M6 2h12v2H6zM4 6h16v2H4zM2 10h20v12H2z",
  ];
const icons = paths.map((d, i) => {
  const ns = "http://www.w3.org/2000/svg",
    icon = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  icon.setAttribute("viewBox", "0 0 24 24");
  path.setAttribute("d", d);
  icon.append(path);
  return { icon, label: labels[i] };
});
const controls = [
  createTabBar(icons, () => {}),
  createGlassSlider("Sample level", 0.55, () => {}),
  createGlassSwitch("Sample switch", true, () => {}),
];
controls.forEach((c, i) =>
  get(["tabs", "slider", "toggle"][i]).append(c.element),
);
const bend = get<HTMLInputElement>("bend");
function update() {
  refraction = bend.valueAsNumber / 100;
  document.querySelector("output")!.value = bend.value + "%";
  document.querySelector<HTMLOutputElement>(
    'output[for="tint-strength"]',
  )!.value = strength.value + "%";
  controls.forEach((c) => c.setMaterial(material()));
  draw();
}
for (const slider of [strength, bend]) {
  slider.oninput = slider.onchange = update;
}
tint.oninput = tint.onchange = () => {
  if (!strength.valueAsNumber) strength.value = "35";
  update();
};
new ResizeObserver(backdrop).observe(scene);
backdrop();
update();
