function copyStyles(
  source: Element,
  target: HTMLElement | SVGElement,
  properties?: readonly string[],
) {
  const computed = getComputedStyle(source);
  for (const property of properties ?? computed)
    target.style.setProperty(property, computed.getPropertyValue(property));
}

function snapshotSvg(original: SVGSVGElement) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", original.getAttribute("viewBox") ?? "0 0 24 24");
  copyStyles(original, svg, ["width", "height", "fill", "color", "display"]);
  for (const child of original.querySelectorAll("path")) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", child.getAttribute("d") ?? "");
    copyStyles(child, path, [
      "fill",
      "fill-rule",
      "stroke",
      "stroke-width",
      "stroke-linejoin",
      "stroke-linecap",
    ]);
    svg.append(path);
  }
  return svg;
}

function snapshot(original: Element): HTMLElement | null {
  // Rebuild passive visuals without copying active elements or event handlers.
  if (
    !/^(DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|P|H[1-6]|A|EM|I|B|STRONG|SPAN|SMALL|BR|BUTTON|FIGURE|FIGCAPTION|CANVAS|IMG)$/.test(
      original.tagName,
    )
  )
    return null;
  const tag = original.localName;
  const clone = document.createElement(
    tag === "img" || tag === "canvas" || tag === "br" ? tag : "div",
  );
  copyStyles(original, clone);
  if (original instanceof HTMLImageElement) {
    for (const attribute of ["crossorigin", "referrerpolicy"]) {
      const value = original.getAttribute(attribute);
      if (value !== null) clone.setAttribute(attribute, value);
    }
    if (original.currentSrc)
      (clone as HTMLImageElement).src = original.currentSrc;
    return clone;
  }

  for (const child of original.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) clone.append(child.textContent ?? "");
    else if (child instanceof SVGSVGElement) clone.append(snapshotSvg(child));
    else if (child instanceof Element) {
      const node = snapshot(child);
      if (node) clone.append(node);
    }
  }
  return clone;
}

/** Local fallback for engines that reject URL filters on the backdrop. An explicitly
 * registered, small image/text subtree is mirrored behind a normal SVG filter. */
export function mirrorBackdrop(
  host: HTMLElement,
  source: HTMLElement,
  filterId: string,
) {
  const clip = document.createElement("span"),
    layer = document.createElement("span"),
    veil = document.createElement("span");
  clip.inert = true;
  clip.setAttribute("aria-hidden", "true");
  clip.style.cssText =
    "position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;z-index:-1";
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  layer.style.filter = "url(#" + filterId + ")";
  veil.style.cssText =
    "position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 100vmax var(--lg-glass-tint,transparent)";
  clip.append(layer, veil);
  let copy: HTMLElement | undefined,
    dirty = true,
    frame = 0,
    visible = false;
  function paint() {
    frame = 0;
    if (!visible) return;
    if (dirty) {
      copy = snapshot(source) ?? undefined;
      if (copy) {
        copy.style.position = "absolute";
        copy.style.margin = "0";
        copy.style.inset = "auto";
        copy.style.translate = "none";
      }
      layer.replaceChildren(...(copy ? [copy] : []));
      dirty = false;
    }
    if (copy) {
      const a = source.getBoundingClientRect(),
        b = host.getBoundingClientRect();
      // Geometry is sampled while visible so CSS transforms, dragging and scroll
      // stay aligned without a full DOM snapshot each frame.

      const sx = host.offsetWidth / b.width,
        sy = host.offsetHeight / b.height;
      copy.style.transformOrigin = "0 0";
      copy.style.transform = "scale(" + sx + "," + sy + ")";
      copy.style.left = (a.left - b.left) * sx + "px";
      copy.style.top = (a.top - b.top) * sy + "px";
      if (
        copy instanceof HTMLCanvasElement &&
        source instanceof HTMLCanvasElement &&
        a.width &&
        a.height &&
        b.width &&
        b.height
      ) {
        const w = Math.max(1, Math.round(b.width)),
          h = Math.max(1, Math.round(b.height));
        if (copy.width !== w) copy.width = w;
        if (copy.height !== h) copy.height = h;
        Object.assign(copy.style, {
          left: "0",
          top: "0",
          width: w + "px",
          height: h + "px",
        });
        const ctx = copy.getContext("2d");
        if (ctx && source.width && source.height) {
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(
            source,
            ((b.x - a.x) * source.width) / a.width,
            ((b.y - a.y) * source.height) / a.height,
            (b.width * source.width) / a.width,
            (b.height * source.height) / a.height,
            0,
            0,
            w,
            h,
          );
        }
      }
      veil.style.backgroundColor = getComputedStyle(host).backgroundColor;
    }
    frame = requestAnimationFrame(paint);
  }
  const show = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !frame) frame = requestAnimationFrame(paint);
  });
  const mark = () => {
    dirty = true;
  };
  const mutations = new MutationObserver(mark);
  const resize = new ResizeObserver(mark);
  show.observe(host);
  mutations.observe(source, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  if (source.parentElement)
    mutations.observe(source.parentElement, { attributes: true });
  resize.observe(source);
  source.addEventListener("load", mark, true);
  host.prepend(clip);
  return () => {
    visible = false;
    cancelAnimationFrame(frame);
    show.disconnect();
    show.takeRecords();
    resize.disconnect();
    mutations.disconnect();
    source.removeEventListener("load", mark, true);
    clip.remove();
  };
}
