import { LiquidGlass, type Material } from "./glass.js";

// The moving lens samples one aligned image of the tab foreground. This keeps
// neighboring glyphs out of the resting pill and avoids nested backdrop filters.
export function tabOptics(items: HTMLElement, thumb: HTMLElement) {
  const source = document.createElement("canvas"),
    ctx = source.getContext("2d")!,
    lens = new LiquidGlass();
  const icons = new Map<SVGElement, { key: string; image: HTMLImageElement }>();
  let pending = 0,
    material: Partial<Material> = {};
  function render() {
    pending = 0;
    if (!thumb.isConnected || !thumb.parentElement?.hasAttribute("data-held"))
      return;
    const base = items.getBoundingClientRect(),
      r = thumb.getBoundingClientRect(),
      scale = Math.min(devicePixelRatio, 2),
      pad = r.height;
    const w = Math.ceil((base.width + 2 * pad) * scale),
      h = Math.ceil((base.height + 2 * pad) * scale);
    if (source.width !== w || source.height !== h) {
      source.width = w;
      source.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
    for (const button of items.querySelectorAll("button")) {
      const svg = button.querySelector("svg"),
        label = button.lastChild;
      if (!svg || !label) continue;
      const style = getComputedStyle(button),
        box = svg.getBoundingClientRect();
      let icon = icons.get(svg);
      if (!icon || icon.key !== style.color) {
        const clone = svg.cloneNode(true) as SVGElement;
        clone.setAttribute("width", String(box.width * scale));
        clone.setAttribute("height", String(box.height * scale));
        clone.setAttribute("color", style.color);
        clone.setAttribute("fill", style.color);
        const image = new Image();
        image.onload = schedule;
        image.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(new XMLSerializer().serializeToString(clone));
        icon = { key: style.color, image };
        icons.set(svg, icon);
      }
      if (icon.image.complete && icon.image.naturalWidth)
        ctx.drawImage(
          icon.image,
          box.x - base.x,
          box.y - base.y,
          box.width,
          box.height,
        );
      const range = document.createRange();
      range.selectNodeContents(label);
      const text = range.getBoundingClientRect();
      ctx.font =
        style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
      ctx.fillStyle = style.color;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText(
        label.textContent ?? "",
        text.x - base.x + text.width / 2,
        text.y - base.y + text.height / 2,
      );
    }
    lens.draw(
      source,
      w,
      h,
      {
        x: (r.x - base.x + pad) * scale,
        y: (r.y - base.y + pad) * scale,
        width: r.width * scale,
        height: r.height * scale,
        radius: (r.height * scale) / 2,
      },
      material,
      "tab",
    );
    Object.assign(lens.canvas.style, {
      left: "0",
      top: "0",
      width: "100%",
      height: "100%",
      borderRadius: "inherit",
      boxShadow: "none",
      pointerEvents: "none",
    });
    if (!lens.canvas.parentElement) thumb.append(lens.canvas);
  }
  function schedule() {
    if (!pending && lens.canvas.parentElement === thumb)
      pending = requestAnimationFrame(render);
  }
  return {
    draw(options: Partial<Material>) {
      material = options;
      cancelAnimationFrame(pending);
      render();
    },
    clear() {
      cancelAnimationFrame(pending);
      pending = 0;
      lens.canvas.remove();
    },
  };
}
