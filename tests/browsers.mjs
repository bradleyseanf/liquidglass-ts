// Exercise actual composited pixels: accepting CSS filter syntax is insufficient.
import assert from "node:assert/strict";
import { launch, openFixture } from "./browser-fixture.mjs";
import { checkBackdrop } from "./backdrop.mjs";
import { checkControls } from "./controls.mjs";
import { PNG } from "pngjs";

const targets = process.argv.slice(2);
for (const name of targets.length
  ? targets
  : ["chrome", "edge", "firefox", "webkit"]) {
  const browser = await launch(name);
  try {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 850 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openFixture(page);
    const sw = page.getByRole("switch", { name: "Test switch" });
    const knob = sw.locator(".lg-switch-thumb"),
      initial = await knob.boundingBox();
    await page.mouse.move(
      initial.x + initial.width / 2,
      initial.y + initial.height / 2,
    );
    await page.mouse.down();
    await page.waitForTimeout(1100);
    assert.equal(await sw.getAttribute("aria-checked"), "false");
    assert((await knob.boundingBox()).width > initial.width * 1.45);
    await verifyWarp(page, knob, name + " held switch");
    await page.mouse.up();
    assert.equal(await sw.getAttribute("aria-checked"), "true");
    const bar = page.locator(".lg-tabs"),
      bounds = await bar.boundingBox();
    await page.mouse.move(
      bounds.x + bounds.width * 0.3,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    const fixedX = Math.round(bounds.x + bounds.width * 0.41);
    await page.mouse.move(fixedX, bounds.y + bounds.height / 2, { steps: 12 });
    const selection = bar.locator(".lg-selection");
    // Let the initial press and lateral impulse settle before isolating each axis.
    await selection.evaluate(
      (el) =>
        new Promise((resolve, reject) => {
          const start = performance.now();
          let previous,
            stable = 0;
          function sample() {
            const position = el.style.translate;
            stable = position && previous === position ? stable + 1 : 0;
            previous = position;
            if (stable >= 5) resolve();
            else if (performance.now() - start > 8000)
              reject(Error("Held tab never settled"));
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        }),
    );
    const heldBox = await selection.boundingBox(),
      restingY = heldBox.y;
    assert(
      bounds.y - restingY > 1 &&
        restingY + heldBox.height - bounds.y - bounds.height > 1,
      name + " held lens must extend beyond both navbar edges",
    );
    for (const y of [bounds.y - 30, bounds.y + bounds.height + 30]) {
      await page.mouse.move(fixedX, y, { steps: 5 });
      await page.waitForTimeout(200);
      assert(
        Math.abs((await selection.boundingBox()).y - restingY) < 0.5,
        name + " let vertical input steer the navbar lens",
      );
    }
    // Sample in the page so a Playwright round trip cannot miss a bounce peak.
    const recording = await selection.evaluateHandle((el) => {
      const layers = [".lg-surface", ".lg-items"].map((selector) =>
        el.parentElement.querySelector(selector),
      );
      const frames = [];
      let frame;
      function sample() {
        const row = [el.getBoundingClientRect().y];
        for (const layer of layers) {
          const { x, y } = layer.getBoundingClientRect();
          row.push(x, y);
        }
        frames.push(row);
        frame = requestAnimationFrame(sample);
      }
      sample();
      return {
        stop() {
          cancelAnimationFrame(frame);
          return frames;
        },
      };
    });
    for (const x of [bounds.x + bounds.width * 0.8, fixedX]) {
      await page.mouse.move(x, bounds.y + bounds.height + 30);
      await page.evaluate(async () => {
        for (let frame = 0; frame < 12; frame++)
          await new Promise((resolve) => requestAnimationFrame(resolve));
      });
    }
    const frames = await recording.evaluate((recording) => recording.stop());
    await recording.dispose();
    assert(
      frames.every((row) =>
        row.slice(1).every((v, i) => v === frames[0][i + 1]),
      ),
      name + " moved navbar or icon row",
    );
    const offsets = frames.map((row) => row[0] - restingY);
    const min = Math.min(...offsets), max = Math.max(...offsets);
    assert(
      min < -1.5 && max > 1.5,
      `${name} horizontal drag moved the lens vertically from ${min} to ${max}px`,
    );

    const canvas = bar.locator(".lg-selection canvas");
    const original = await canvas.evaluate((c) => c.toDataURL());
    await page.evaluate(() => window.setRefraction(0));
    await page.waitForFunction(
      (previous) =>
        document.querySelector(".lg-selection canvas").toDataURL() !== previous,
      original,
    );
    await page.evaluate(() => window.setRefraction(1));
    await page.mouse.up();
    assert.equal(await bar.locator("[aria-current=page]").innerText(), "Three");
    assert.equal(
      await canvas.count(),
      0,
      name + " left a stale tab image after release",
    );
    assert.equal(
      await bar.locator(".lg-tab-viewport").evaluate((el) => el.style.clipPath),
      "",
    );
    await page.waitForFunction(
      () =>
        document.querySelector(".lg-selection").style.translate === "" ||
        document.querySelector(".lg-selection").style.translate === "0px 0px",
    );
    await page.mouse.move(
      bounds.x + bounds.width * 0.3,
      bounds.y + bounds.height / 2,
    );
    await bar.evaluate(
      (el) =>
        (el.style.background =
          "repeating-linear-gradient(45deg,#444 0 4px,#aaa 4px 10px)"),
    );
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    assert.equal(
      await canvas.count(),
      0,
      name + " striped backdrop retained a stale image",
    );
    const slider = page.locator(".lg-slider input");
    const sliderThumb = page.locator(".lg-knob"),
      rest = await sliderThumb.boundingBox();
    await page.mouse.move(rest.x + rest.width / 2, rest.y + rest.height / 2);
    await page.mouse.down();
    await page.mouse.move(rest.x + 60, rest.y + rest.height / 2, {
      steps: 8,
    });
    await page.waitForTimeout(300);
    await verifyWarp(page, sliderThumb, name + " held slider");
    await page.mouse.up();
    await slider.focus();
    await slider.press("End");
    assert.equal(await slider.inputValue(), "100");

    await page.waitForTimeout(250);
    await verifyWarp(page, page.locator("#lens"), name + " patterned backdrop");
    const lens = page.locator("#lens");
    for (const [color, expected] of [
      ["#000000", [0, 0, 0]],
      ["#f82864", [248, 40, 100]],
    ]) {
      await page.evaluate((color) => window.setTint(color, 1), color);
      const png = PNG.sync.read(await lens.screenshot());
      const center =
        (Math.floor(png.height / 2) * png.width + Math.floor(png.width / 2)) *
        4;
      expected.forEach((v, i) =>
        assert(Math.abs(png.data[center + i] - v) < 3, name + " tint " + color),
      );
    }
    await checkBackdrop(page);
    await checkControls(page);
    await checkExistingNavbarSpring(page);
    assert.deepEqual(errors, []);
    console.log(name, browser.version(), "passed");
  } finally {
    await browser.close();
  }
}

async function verifyWarp(page, lens, label) {
  const crop = await lens.boundingBox();
  const capture = async () =>
    PNG.sync.read(await page.screenshot({ clip: crop }));
  const before = await capture();
  const saved = await lens.evaluate((el) => {
    const mirror = el.querySelector("[inert] > span");
    const values = [el.style.backdropFilter, mirror?.style.filter];
    el.style.backdropFilter = "none";
    if (mirror) mirror.style.filter = "none";
    return values;
  });
  const after = await capture();
  await lens.evaluate((el, [native, filtered]) => {
    el.style.backdropFilter = native;
    const mirror = el.querySelector("[inert] > span");
    if (mirror) mirror.style.filter = filtered;
  }, saved);
  let changes = 0;
  for (let i = 0; i < before.data.length; i += 4)
    if (
      [0, 1, 2].some(
        (c) => Math.abs(before.data[i + c] - after.data[i + c]) > 5,
      )
    )
      changes++;
  assert(
    changes > before.width * before.height * 0.012,
    label + " produced only " + changes + " displaced pixels",
  );
}

async function checkExistingNavbarSpring(page) {
  const results = await page.evaluate(async () => {
    const { attachGlassTabMotion } = await import("/dist/src/controls.js");
    const nav = document.createElement("nav");
    const thumb = document.createElement("span");
    thumb.style.translate = "2px 0px";
    nav.append(thumb);
    document.body.append(nav);
    let painted = 0, activated = 0;
    nav.addEventListener("click", () => activated++);
    const cleanup = attachGlassTabMotion(nav, thumb, () => painted++);
    const pointer = (type, clientX) =>
      nav.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 60, pointerType: "touch", button: 0, clientX,
      }));
    async function frames(count) {
      const samples = [];
      for (let i = 0; i < count; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const xy = thumb.style.translate.split(" ").map(parseFloat);
        samples.push(xy.length === 2 ? xy : [0, 0]);
      }
      return samples;
    }
    pointer("pointerdown", 30);
    const press = await frames(12);
    pointer("pointermove", 70);
    const forward = await frames(8);
    pointer("pointermove", 30);
    const reverse = await frames(8);
    pointer("pointercancel", 30);
    const start = performance.now();
    while (thumb.style.translate && performance.now() - start < 4000)
      await frames(1);
    const settled = thumb.style.translate === "";
    cleanup();
    cleanup();
    const calls = painted;
    pointer("pointerdown", 30);
    await frames(4);
    const result = {
      lifted: press.some(([, y]) => y < -1),
      forward: forward.some(([x]) => x < -0.5),
      reverse: reverse.some(([x]) => x > 0.5),
      settled,
      restored: thumb.style.translate === "2px" || thumb.style.translate === "2px 0px",
      frozen: calls === painted,
      activated,
    };
    nav.remove();
    return result;
  });
  assert.deepEqual(results, {
    lifted: true, forward: true, reverse: true, settled: true,
    restored: true, frozen: true, activated: 0,
  });
}
