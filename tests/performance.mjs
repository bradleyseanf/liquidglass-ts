// Measures frame delivery while a captured pointer sweeps the public tab control.
// Run serially, with other browser work stopped, on the machine under test.
import { launch, openFixture } from "./browser-fixture.mjs";

const targets = process.argv.slice(2);
for (const name of targets.length
  ? targets
  : ["chrome", "edge", "firefox", "webkit"]) {
  const browser = await launch(name);
  try {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 800 },
      deviceScaleFactor: 1,
    });
    await openFixture(page);
    const rates = name === "chrome" ? [1, 4, 6] : [1];
    const session =
      name === "chrome" ? await page.context().newCDPSession(page) : null;
    for (const rate of rates) {
      if (session)
        await session.send("Emulation.setCPUThrottlingRate", { rate });
      const bar = page.locator(".lg-tabs"),
        r = await bar.boundingBox();
      await bar.evaluate((el) =>
        el.addEventListener(
          "pointerdown",
          (e) => (el.dataset.pointer = String(e.pointerId)),
          { once: true },
        ),
      );
      await page.mouse.move(r.x + 20, r.y + r.height / 2);
      await page.mouse.down();
      const intervals = await bar.evaluate(
        (el) =>
          new Promise((resolve) => {
            const r = el.getBoundingClientRect(),
              samples = [];
            let last = 0,
              start = 0;
            function tick(now) {
              if (!start) start = now;
              if (last && now - start > 600) samples.push(now - last);
              last = now;
              el.dispatchEvent(
                new PointerEvent("pointermove", {
                  pointerId: Number(el.dataset.pointer),
                  buttons: 1,
                  clientX:
                    r.x +
                    r.width * (0.5 + 0.39 * Math.sin((now - start) / 250)),
                  clientY: r.y + r.height / 2,
                  bubbles: true,
                }),
              );
              if (now - start < 3600) requestAnimationFrame(tick);
              else resolve(samples);
            }
            requestAnimationFrame(tick);
          }),
      );
      await page.mouse.up();
      intervals.sort((a, b) => a - b);
      console.log(
        JSON.stringify({
          browser: name,
          version: browser.version(),
          cpuSlowdown: rate,
          frames: intervals.length,
          fps: +(
            (1000 * intervals.length) /
            intervals.reduce((a, b) => a + b, 0)
          ).toFixed(1),
          p95ms: +intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
          over25ms: intervals.filter((n) => n > 25).length,
        }),
      );
    }
  } finally {
    await browser.close();
  }
}
