import assert from "node:assert/strict";

export async function checkControls(page) {
  const fixture = await page.evaluateHandle(async () => {
    const { createTabBar, createGlassSwitch, createGlassSlider } =
      await import("/dist/src/controls.js");
    const items = ["A", "B", "C", "D", "E"].map((label) => ({
      label,
      icon: document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    }));
    const countFilters = () => document.querySelectorAll('filter[id^="glass-"]').length;
    const before = countFilters();
    let initializationError;
    try {
      createTabBar(items, () => { throw new Error("initial callback"); });
    } catch (error) {
      initializationError = error.message;
    }
    const leakedFilters = countFilters() - before;
    const changes = { tabs: [], toggle: [], slider: [] };
    const tabs = createTabBar(items, (i) => changes.tabs.push(i));
    const toggle = createGlassSwitch("Cancel test", false, (v) =>
      changes.toggle.push(v),
    );
    const slider = createGlassSlider("Cleanup test", 0.5, (v) =>
      changes.slider.push(v),
    );
    const container = document.createElement("section");
    container.id = "control-regressions";
    container.append(tabs.element, toggle.element, slider.element);
    document.body.prepend(container);
    return { items, changes, tabs, toggle, slider, container, initializationError, leakedFilters };
  });
  assert.deepEqual(
    await fixture.evaluate((f) => [f.initializationError, f.leakedFilters]),
    ["initial callback", 0],
  );
  const group = page.locator("#control-regressions");
  const first = group.getByRole("button", { name: "A", exact: true });
  const box = await first.boundingBox();
  await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2);
  assert.deepEqual(await fixture.evaluate((f) => f.changes.tabs), [0, 0]);

  // Mounted buttons still determine the index after the caller reuses its array.
  await fixture.evaluate((f) => f.items.splice(0));
  await group.getByRole("button", { name: "E", exact: true }).click();
  assert.deepEqual(await fixture.evaluate((f) => f.changes.tabs), [0, 0, 4]);

  const toggle = group.getByRole("switch");
  const knob = await toggle.boundingBox();
  const x = knob.x + knob.width / 2;
  const y = knob.y + knob.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await toggle.dispatchEvent("lostpointercapture", { pointerId: -1 });
  assert.equal(await toggle.getAttribute("data-held"), "");
  await toggle.evaluate((el) =>
    el.addEventListener("pointermove", (e) => el.releasePointerCapture(e.pointerId), {
      once: true,
    }),
  );
  await page.mouse.move(x + 12, y);
  await page.mouse.move(x + 14, y);
  await page.mouse.up();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  assert.equal(await toggle.getAttribute("data-held"), null);
  assert.deepEqual(await fixture.evaluate((f) => f.changes.toggle), [false]);

  const afterDestroy = await fixture.evaluate(
    ({ tabs, toggle, slider, changes, container }) => {
      const button = tabs.element.querySelector("button");
      const input = slider.element.querySelector("input");
      for (const control of [tabs, toggle, slider]) control.destroy();
      button.click();
      toggle.element.click();
      input.value = "90";
      input.dispatchEvent(new Event("input"));

      container.append(tabs.element);
      tabs.element.dataset.held = "";
      tabs.setMaterial({ depth: 0.2 });
      tabs.destroy();
      const retained = tabs.element.isConnected;
      const canvas = tabs.element.querySelector(".lg-selection canvas") !== null;
      container.remove();
      return { changes, retained, canvas };
    },
  );
  assert.deepEqual(afterDestroy, {
    changes: { tabs: [0, 0, 4], toggle: [false], slider: [0.5] },
    retained: true,
    canvas: false,
  });
  await fixture.dispose();
}
