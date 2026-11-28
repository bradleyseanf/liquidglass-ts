import assert from "node:assert/strict";

export async function checkBackdrop(page) {
  const fixture = await page.evaluateHandle(async () => {
    const { attachGlass } = await import("/dist/src/glass.js");
    const { mirrorBackdrop } = await import("/dist/src/html-backdrop.js");
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:0;left:0;width:12px;height:12px;isolation:auto!important;border-top-left-radius:3px!important;border-bottom-right-radius:2px;box-shadow:none!important;--lg-glass-tint:red!important";
    const source = document.createElement("div");
    const pixels = document.createElement("canvas");
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.setAttribute("crossorigin", "");
    image.src = pixels.toDataURL();
    pixels.getContext("2d").fillRect(0, 0, 1, 1);
    image.srcset = pixels.toDataURL() + " 1x";
    source.append(image, document.createElement("br"), new Image());
    document.body.append(source, host);
    await image.decode();

    const filterCount = () => document.querySelectorAll("filter").length;
    const initialCount = filterCount();
    const properties = [
      "isolation", "backdrop-filter", "box-shadow", "--lg-glass-tint",
      "border-top-left-radius", "border-bottom-right-radius",
    ];
    const styles = () => properties.map((name) => [
      host.style.getPropertyValue(name), host.style.getPropertyPriority(name),
    ]);
    const original = styles();
    function rejectsOverlap(change) {
      try {
        change();
        return false;
      } catch (error) {
        return error.message.includes("separate layers");
      }
    }
    const rejectedAttach = rejectsOverlap(() => attachGlass(host, {}, 3, host));
    const filtersAfterFailure = filterCount();
    const variableRadius = document.createElement("div");
    variableRadius.style.cssText =
      "width:12px;height:12px;--r:3px 8px;border-radius:var(--r)!important";
    document.body.append(variableRadius);
    attachGlass(variableRadius).destroy();
    const restoredShorthand =
      variableRadius.style.borderRadius === "var(--r)" &&
      variableRadius.style.getPropertyPriority("border-radius") === "important" &&
      getComputedStyle(variableRadius).borderTopLeftRadius === "3px";
    variableRadius.style.setProperty("border-top-left-radius", "1px");
    attachGlass(variableRadius).destroy();
    variableRadius.style.setProperty("--r", "5px 9px");
    const restoredMixed =
      getComputedStyle(variableRadius).borderTopLeftRadius === "1px" &&
      getComputedStyle(variableRadius).borderTopRightRadius === "9px";
    variableRadius.remove();
    const lens = attachGlass(host, {}, 3, source);
    const mirror = host.firstElementChild;
    const rejectedChange = rejectsOverlap(() => lens.setBackdrop(host));
    const keptMirror = host.firstElementChild === mirror;
    // Exercise the image-copy path on native-filter browsers as well.
    const stopExtraMirror = mirror ? undefined : mirrorBackdrop(host, source, "test");
    return {
      host, source, image, lens, stopExtraMirror, original, styles, filterCount,
      initialCount, rejectedAttach, filtersAfterFailure, rejectedChange, keptMirror,
      restoredShorthand, restoredMixed,
    };
  });
  try {
    await page.waitForFunction(({ host }) => host.querySelector("img"), fixture);
    const result = await fixture.evaluate((f) => {
      const [image, empty] = f.host.querySelectorAll("img");
      const privacy = {
        policy: image.referrerPolicy,
        crossorigin: image.getAttribute("crossorigin"),
        selected: image.src === f.image.currentSrc && image.src !== f.image.src,
        unsetCrossorigin: !empty.hasAttribute("crossorigin"),
        unsetSource: !empty.hasAttribute("src"),
        lineBreak: Boolean(f.host.querySelector("br")),
      };
      f.stopExtraMirror?.();
      f.lens.setBackdrop();
      f.lens.setBackdrop(f.source);
      f.lens.destroy();
      const restored = JSON.stringify(f.original) === JSON.stringify(f.styles());
      f.host.style.boxShadow = "inset 0 0 1px blue";
      const afterDestroy = f.host.style.cssText;
      f.lens.setMaterial({ tint: "red" });
      f.lens.setBackdrop(f.source);
      f.lens.destroy();
      return {
        ...privacy, rejectedAttach: f.rejectedAttach,
        restoredShorthand: f.restoredShorthand, restoredMixed: f.restoredMixed,
        noLeakedFilter: f.filtersAfterFailure === f.initialCount,
        rejectedChange: f.rejectedChange, keptMirror: f.keptMirror, restored,
        stayedDestroyed: f.host.style.cssText === afterDestroy &&
          !f.host.childElementCount && f.filterCount() === f.initialCount,
      };
    });
    assert.deepEqual(result, {
      policy: "no-referrer", crossorigin: "", selected: true,
      unsetCrossorigin: true, unsetSource: true, lineBreak: true,
      rejectedAttach: true, noLeakedFilter: true, rejectedChange: true,
      keptMirror: true, restored: true, restoredShorthand: true,
      restoredMixed: true, stayedDestroyed: true,
    });
  } finally {
    await fixture.evaluate(({ stopExtraMirror, lens, source, host }) => {
      stopExtraMirror?.();
      lens.destroy();
      host.remove();
      source.remove();
    });
    await fixture.dispose();
  }
}
