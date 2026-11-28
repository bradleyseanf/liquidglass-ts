/** Local fallback for engines that reject URL filters on the backdrop. An explicitly
 * registered, small image/text subtree is mirrored behind a normal SVG filter. */
export function mirrorBackdrop(
  host: HTMLElement,
  source: HTMLElement,
  filterId: string,
) {
  if (source.contains(host) || host.contains(source))
    throw new Error("The backdrop and lens must be separate layers.");
  const clip = document.createElement("span"),
    layer = document.createElement("span"),
    veil = document.createElement("span");
  const isolation = host.style.isolation;
  host.style.isolation = "isolate";
  clip.inert = true;
  clip.setAttribute("aria-hidden", "true");
  clip.style.cssText =
    "position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;z-index:-1";
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  layer.style.filter = "url(#" + filterId + ")";
  veil.style.cssText =
    "position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 100vmax var(--lg-glass-tint,transparent)";
  clip.append(layer, veil);
  host.prepend(clip);
  let copy: HTMLElement | undefined,
    dirty = true,
    frame = 0,
    visible = false;
  function snapshot(original: Element): HTMLElement | null {
    // Mirror passive visuals. Interactive controls, embedded documents and scripts
    // are deliberately outside the text/photo source contract.
    if (
      !/^(DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|P|H[1-6]|A|EM|I|B|STRONG|SPAN|SMALL|BR|BUTTON|FIGURE|FIGCAPTION|CANVAS|IMG)$/.test(
        original.tagName,
      )
    )
      return null;
    const clone = document.createElement(
      original.tagName === "IMG"
        ? "img"
        : original.tagName === "CANVAS"
          ? "canvas"
          : "div",
    );
    const css = getComputedStyle(original);
    for (const property of css)
      clone.style.setProperty(property, css.getPropertyValue(property));
    if (original instanceof HTMLImageElement)
      (clone as HTMLImageElement).src = original.currentSrc || original.src;
    else
      for (const child of original.childNodes) {
        if (child.nodeType === Node.TEXT_NODE)
          clone.append(child.textContent ?? "");
        else if (child instanceof SVGSVGElement) {
          const svg = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg",
          );
          svg.setAttribute(
            "viewBox",
            child.getAttribute("viewBox") ?? "0 0 24 24",
          );
          for (const prop of ["width", "height", "fill", "color", "display"])
            svg.style.setProperty(
              prop,
              getComputedStyle(child).getPropertyValue(prop),
            );
          child.querySelectorAll("path").forEach((p) => {
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", p.getAttribute("d") ?? "");
            for (const prop of [
              "fill",
              "fill-rule",
              "stroke",
              "stroke-width",
              "stroke-linejoin",
              "stroke-linecap",
            ])
              path.style.setProperty(
                prop,
                getComputedStyle(p).getPropertyValue(prop),
              );
            svg.append(path);
          });
          clone.append(svg);
        } else if (child instanceof Element) {
          const node = snapshot(child);
          if (node) clone.append(node);
        }
      }
    return clone;
  }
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
  show.observe(host);
  const mark = () => {
    dirty = true;
  };
  const mutations = new MutationObserver(mark);
  mutations.observe(source, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  if (source.parentElement)
    mutations.observe(source.parentElement, { attributes: true });
  const resize = new ResizeObserver(mark);
  resize.observe(source);
  source.addEventListener("load", mark, true);
  return () => {
    visible = false;
    cancelAnimationFrame(frame);
    show.disconnect();
    resize.disconnect();
    mutations.disconnect();
    source.removeEventListener("load", mark, true);
    clip.remove();
    host.style.isolation = isolation;
  };
}
