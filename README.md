[![Browser checks](https://github.com/bradleyseanf/liquidglass-ts/actions/workflows/browsers.yml/badge.svg?branch=dev)](https://github.com/bradleyseanf/liquidglass-ts/actions/workflows/browsers.yml) [![npm](https://img.shields.io/npm/v/liquidglass-ts)](https://www.npmjs.com/package/liquidglass-ts) [![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

# liquidglass-ts

[![A glass lens refracting the liquidglass-ts wordmark](https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/wordmark.png)](https://bradleyseanf.github.io/liquidglass-ts/)

A drop-in, TypeScript-only take on glassmorphism, aiming for a 1:1 recreation of Apple’s Liquid Glass. Live lenses bend text and pictures as you drag. Controls expand and spring back when held. Zero runtime dependencies. No WebGL.

**[Try the playground](https://bradleyseanf.github.io/liquidglass-ts/)** · Install with `npm install liquidglass-ts`.

```ts
import "liquidglass-ts/controls.css";
import { createGlassSwitch } from "liquidglass-ts/controls";

const wifi = createGlassSwitch("Wi-Fi", true, enabled => console.log(enabled));
document.body.append(wifi.element);
// Call wifi.destroy() when removing the control.
```

| Asset | API |
| --- | --- |
| Lens over HTML text or pictures | `attachGlass(overlay, material, radius, backdrop)` |
| Lens over a canvas you draw | `new LiquidGlass().draw(…)` |
| Tab bar, slider, switch | `createTabBar`, `createGlassSlider`, `createGlassSwitch` from `liquidglass-ts/controls` |

![Tab bar, slider and held glass switch in the playground](https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/controls.png)

For HTML lenses, position the overlay above a separate backdrop element and pass both to `attachGlass`. For canvas lenses, redraw after the source or lens moves.
