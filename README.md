<p align="center">
  <a href="https://github.com/bradleyseanf/liquidglass-ts/actions/workflows/browsers.yml"><img alt="Browser checks" src="https://github.com/bradleyseanf/liquidglass-ts/actions/workflows/browsers.yml/badge.svg?branch=dev"></a>
  <a href="https://www.npmjs.com/package/liquidglass-ts"><img alt="npm version" src="https://img.shields.io/npm/v/liquidglass-ts/latest?cacheSeconds=300"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <a href="https://bradleyseanf.github.io/liquidglass-ts/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/wordmark-dark.svg">
    <img alt="liquidglass-ts" width="232" src="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/wordmark-light.svg">
  </picture></a>
</p>

A drop-in, TypeScript-only take on glassmorphism, aiming for a 1:1 recreation of Apple’s Liquid Glass. Live lenses bend text and pictures as you drag. Controls expand and spring back when held. Zero runtime dependencies. No WebGL.

<p align="center"><a href="https://bradleyseanf.github.io/liquidglass-ts/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/clear-bubble-dark.png">
  <img width="164" height="62" alt="Try Demo" src="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/clear-bubble-light.png">
</picture></a></p>

Install with `npm install liquidglass-ts`.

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
| Tab bar with built-in spring motion | `createTabBar` |
| Keep an existing navbar and add the same spring | `attachGlassTabMotion(navbar, thumb, onFrame?)` from `liquidglass-ts/controls` |
| Slider | `createGlassSlider` |
| Switch | `createGlassSwitch` |

| Held control | Live playground capture |
| --- | --- |
| Tab bar mid-drag | <img width="310" alt="The glass selection refracts the Library and Favorites tabs" src="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/tab-bar-held.png"> |
| Slider mid-drag | <img width="205" alt="Expanded glass slider thumb bending the blue track" src="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/slider-held.png"> |
| Switch held on | <img width="106" alt="Expanded switch lens revealing the green rail" src="https://raw.githubusercontent.com/bradleyseanf/liquidglass-ts/main/assets/switch-held.png"> |

For smoked glass, call `setMaterial({ tint: "#000000", tintOpacity: 0.35 })` on a lens or control. Choose another CSS color for a colored tint, or set opacity to zero for clear glass. Canvas lenses take the same options in `draw`.

For HTML lenses, position the overlay above a separate backdrop element and pass both to `attachGlass`. For canvas lenses, use an origin-clean source canvas and redraw after the source or lens moves.

The control constructors call `onChange` once with the initial value. Sliders report a fraction from 0 to 1. Tab indices start at zero. Each tab mounts the SVG element you supply as its icon, so use trusted SVGs. Labels are plain text. Call `destroy()` when removing a control or detaching an HTML lens.

## Working locally

Run `npm ci` to install the development dependencies and `npm run dev` to build and serve the playground. The library lives in `src/` and the playground lives in `site/`.

To run the browser checks for one engine, install it with `npx playwright-core install --with-deps firefox` and run `npm test -- firefox`. The full `npm test` suite uses Chrome, Edge, Firefox, and WebKit.

### Spring motion for existing markup

`createTabBar`, `createGlassSlider`, and `createGlassSwitch` include their spring by default. If you keep your own navbar and routing, attach the same tab spring once to its visual thumb:

```ts
import { attachGlassTabMotion } from "liquidglass-ts/controls";

const detach = attachGlassTabMotion(navbar, visualThumb, redrawOptics);
// Call detach() when unmounting.
```

Use a dedicated thumb layer; the binding owns its inline `translate` while mounted. The optional callback runs after translation so your refraction and cutout can follow the lens. The binding respects reduced motion and leaves navigation, hit targets, and pointer capture to your navbar. The low-level optical renderer alone does not install gestures.
