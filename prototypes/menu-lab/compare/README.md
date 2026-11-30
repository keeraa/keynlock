# Three watercolor backends

Open `../compare.html` through the existing static server. This is an isolated comparison; the original watercolor menu remains in `../drawings.html#2`.

- **Fluid Simulation:** a Three.js render-target adaptation of the stable-fluid pipeline used by [Pavel Dobryakov](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) and described in [GPU Gems, chapter 38](https://developer.nvidia.com/gpugems/gpugems/part-vi-beyond-triangles/chapter-38-fast-fluid-dynamics-simulation-gpu). Includes velocity advection, vorticity confinement, divergence, 12 Jacobi pressure iterations, pressure projection and pigment transport. It is a local adaptation of the algorithm, not an embedded copy of Pavel's demo.
- **GPUComputationRenderer:** the official Three.js addon, unmodified, running two actual compute variables (`inkTex`, `velocityTex`). A wet-paper transport model adds moisture gradients, diffusion, drying and bounded subtractive pigment deposition. Calls `compute()` each simulation step.
- **WebGPU + TSL:** `WebGPURenderer`, real TSL `Fn` node materials and half-float render targets. Uses the same transport equations and numerical parameters as the GCR implementation, expressed as node graphs. It uses GPU render passes, not storage-buffer compute. The active backend is displayed; WebGL fallback is identified as such. In this task's browser the native WebGPU backend was verified.

## Fair comparison and limits

All modes use the same 256×256 fields, palette, initial deposits, screen composition, pixel ratio 1, 60 Hz simulation, pointer input and deterministic 10-second drawing. Only one renderer runs at a time. Shader initialization and a short warm-up precede measurement. The pressure solver is a different physical approximation from the two transport models, so the comparison evaluates complete prototypes, not a claim that one rendering API inherently produces better pictures.

“Сравнить все” runs the same route through all three modes sequentially. The panel shows displayed-frame cadence (FPS / p95), not GPU timestamp duration. Results also contain CPU submission p95 and actual backend, in the `data-metrics` attribute on `#results`. Browser refresh rate, driver and load affect results; this is a local comparison, not a cross-device benchmark. Menu buttons use ordinary clicks; brush input is ignored over UI controls.

## Dependencies

`vendor` contains an unchanged local copy of Three.js **0.186.1** and its GPUComputationRenderer / Pass addons. All three backends use the same release. The comparison intentionally does not mix its runtime with the older menu's r187 files. `vendor/LICENSE.three` preserves the MIT license. No CDN or remote media is required at runtime.

## Edge softness and temporal stability

01 reduces vorticity confinement from 8 to 2 and filters the low-density boundary at field resolution. 02/03 use a wider nine-tap boundary filter. The filter does not feed back into the pigment state. Injection grain has only 5% amplitude; paper grain is a deterministic static texture.

03 owns fixed texture nodes per ping-pong phase. Explicit render-target UV correction prevents alternate frames from flipping vertically. The regression check (`?verify=1#webgpu`) seeds a non-symmetric dry stationary field and compares six GPU-rendered frames. It must report zero changed channels. The verified native WebGPU run produced maxDelta 0 and passed; raw output is in `stability.json`.

## Verified local run

After these changes the sequential 10-second comparison measured:

| Mode | displayed FPS | frame p95 | CPU submission p95 |
| --- | --- | --- | --- |
| Fluid Simulation | 60 | 17.4 ms | 0.2 ms |
| GPUComputationRenderer | 60 | 17.6 ms | 0.2 ms |
| WebGPU + TSL | 60 | 17.6 ms | 0.3 ms |

The run contained 600–602 samples per mode. These capped results measure display cadence in this browser, not maximum GPU throughput. Raw output: `results.json`. Updated previews are `preview-fluid-fixed.png`, `preview-gpgpu-fixed.png`, and `preview-webgpu-fixed.png`.

## 04 — Watercolor smoke

`#smoke` adds an impact-driven smoke experiment. Click the background, use “Бросить картину”, or drag and release the painting. A short fall animation precedes the fluid impulse. The picture reuses a local KEYNLOCK workshop image.

This is a **2D top-down shallow-gap approximation**, not a volumetric 3D smoke or rigid-body solver. GPU passes solve semi-Lagrangian velocity/pigment advection, curl confinement, divergence, 12 pressure iterations, projection and exponential density dissipation. The painting is a rectangular solid mask with pressure-neighbour boundary handling and blocked inward velocity. A brief perimeter source models smoke squeezed out by impact; its prescribed strength and palette are artistic parameters. No growing smoke sprites are used. At rest all pigment decays, leaving the original paper.

Mode 04 shares the 256² fluid solver with 01. The 60 Hz cap is retained. `?verify=1#smoke` records GPU density readbacks at 90, 240 and 660 steps. The check verifies finite values, smoke on all four sides, and final density below 20% of the middle sample. Local run passed: mass 4019.8 → 1375.4 → 82.2; all four sides received pigment. The 10-second displayed-frame benchmark returned 60 FPS, p95 17.1 ms, CPU submission p95 0.4 ms. See `smoke-check.json`, `smoke-results.json`, and `preview-smoke.png`.

### Momentum lifetime correction

Smoke velocity damping now uses exp(-0.06 × dt), independently from pigment's exp(-0.38 × dt), instead of 0.985 per frame. Velocity diffusion is 0.02; pigment diffusion remains 0.025. This preserves the existing emission and curl shape while avoiding an almost static density field after three seconds. No continuing artificial wind was added.

GPU readback, density-weighted speed in grid cells/second:

| Smoke age | Before | After |
| --- | --- | --- |
| 3.65 s | 0.881 | 7.761 |
| 6.65 s | 0.058 | 4.503 |
| 10.65 s | 0.001 | 2.598 |

The check now samples 90/240/420/660 steps and asserts continued motion as well as finite fields, four-sided emission and fading density. It passed; final density was 4.7% of the 3.65-second sample. Display cadence: 60 FPS, p95 17.5 ms. See `smoke-motion-before.json`, updated `smoke-check.json`, `smoke-results.json`, and `preview-smoke-motion.png`.

### Collection keys as fluid obstacles

04 now places the collection's **Подвальный, Архивный, Дворцовый, Алхимический** keys around the painting. `keys.js` reuses the already integrated SIKISI `keynlock-keys-factory` modules without modifying their source. A page-local import-map adapter binds their Three import to the comparison's existing runtime.

The same meshes and orthographic camera render both the visible keys and a nearest-filtered 256² solid mask. Pressure relaxation and projection use solid-neighbour pressure boundaries; divergence reflects normal velocity at solids. Advection checks its backtrace segment against obstacles to avoid crossing thin shafts. Masked cells have zero velocity and pigment. Holes and teeth follow the rasterized collection geometry, subject to the simulation grid's resolution. The mask is rebuilt on layout/viewport changes, not each frame. Key geometry, per-model material caches and obstacle GPU resources are disposed when switching away.

Verified run: 682 solid key cells; pigment and velocity inside these cells were exactly zero at all four sampled ages. Smoke remained present on all four sides, continued moving through 10.65 s, and faded. `smoke-keys-check.json` contains the readbacks; `smoke-keys-results.json` contains the 10-second benchmark (60 FPS, frame p95 17.5 ms, CPU submission p95 0.5 ms). Switching 04 → 01 → 04 succeeded without console errors. Preview: `preview-smoke-keys.png`.


### Reusable release 1.0.0

The smoke solver now lives in `js/effects/watercolor-smoke/`. `smoke-engine.js` supplies the menu renderer and adapts its API. `gl.js` contains only variants 01/02. The default preset is frozen; a standalone demo lives at `/prototypes/watercolor-smoke/index.html`. Four GPU sample sets exactly match the pre-extraction `smoke-keys-check.json`. The source archive is `artifacts/watercolor-smoke-1.0.0.zip`; integration and API contracts are in the module README.
