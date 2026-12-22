# Portfolio performance audit

## Scope and method

I compared the working tree as supplied, including the existing extended bat track, with the optimized production build. Both use Next.js 16.5.3 and a local production server. The tests used headless Chrome through Playwright and the Chrome DevTools Protocol with software WebGL allowed. Desktop used a 1280 x 720 viewport at DPR 1. Mobile emulation used 390 x 844, DPR 2, touch and 3x CPU throttling. These are lab samples from the same host. No physical phone, old laptop or dedicated integrated-GPU test rig was available.

The page opened with a fresh browser context. I measured startup resources 2.7 seconds after DOMContentLoaded, clicked Skip intro, then sampled the rack, About, Skills, bat takeover and Contact. Each sample lasted 2.5 seconds, after waiting for the scroll to settle (500 ms at About to include assembly). Frame times come from requestAnimationFrame, task time from the DevTools Performance domain and long tasks from PerformanceObserver. The WebGL probe counted clear calls across contexts, a measure of activity rather than GPU time. The Lighthouse mobile navigation audit is a separate cold run that stays on the gate. Timing and network variation affect when delayed chunks enter the measurement window.

## What the profile showed

- The rack used demand rendering but each cable invalidated the scene every frame. WebGL continued at Contact. Rendering paused outside the hero after the change.
- The contour field covered the combined height of About, the sticky track and Projects. This surface was cleared and stroked up to 30 times per second. A viewport strip now follows the scroll position, with 240 CSS pixels of extra drawing on either side. The world coordinates and fade stay aligned. Terrain samples are shared across the field, but contour tracing and pixel drawing are limited to the strip.
- The portrait already used face-weighted sampling, typed arrays, a batched Points draw, a shader for grain appearance and a reusable CPU fallback. The new implementation adapts the existing draw range and resolution, keeps the same buffers for pointer movement, and sleeps offscreen and at rest. Minimal displays the assembled grains.
- The shipping containers are CSS 3D with finite GSAP timelines. They do not have a separate GPU scene. The animated element moves to a modal, so the dialog is the visibility target.
- The honeycomb previously ran three Web Animations on every tile. Only the current tile and the outgoing trail now run during a handoff. Hover and the existing reduced-motion behavior remain.
- The existing Canvas 2D bat sheet has seven active frames on a 400 ms cycle. The scene now prepares near the track and reuses retired bat objects. The independent simulation retains its bounded delta and stops offscreen. The 400svh desktop and 290svh mobile tracks and the normal-flow Projects boundary are unchanged.
- The rack now groups twelve interior chips and six fins into two instanced meshes, reduces cable subdivisions, uses a single quality-limited idle timer and caps DPR. Camera, drag and intro updates remain independent. Existing contact shadows use a small generated texture. There was no real-time shadow-map or post-processing chain to remove. Procedural labels are rasterized smaller when created under low quality. Texture compression would add conversion and decoder work for these runtime-generated labels.
- The initial gate can render without the rack chunk. Portrait preparation waits for the gate to release the home content. The navigation indicator uses CSS, removing the only Motion import. The unused GSAP React wrapper was also removed. The existing next/font families, optimized portrait WebP, original public artwork and reference assets remain. Large source SVGs are not startup requests. I left originals in place because one is documented as a portrait source and public URLs can have external consumers.

## Quality control

The sliders button beside the navigation opens a native quality selector. Auto starts at Balanced. Two consecutive one-second averages must exceed the current budget (21, 28 or 52 ms respectively) to step down. Samples are capped at 100 ms, with an eight-second downgrade cooldown. Upgrades require twenty healthy seconds below 18.5 ms and a five-second cooldown follows promotion. Hidden tabs discard partial samples. Manual overrides persist in local storage and stop the sampler. Reduced motion is independent of the quality preference.

| Setting | DPR cap | Contour FPS cap | Portrait budget | Bat budget | Idle cable updates/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| High | 1.5 | 30 | 100% | 100% | 45 |
| Balanced | 1.25 | 20 | 78% | 80% | 30 |
| Performance | 1 | 12 | 52% | 58% | 15 |
| Minimal | 0.85 | static | 36% | 35% | 0 |

DPR caps apply to the rack, terrain and portrait. The bat canvas retains its own pixel-art resolution cap. Counts are relative to the scene's existing device budget.

## Files changed in this pass

- `package.json`, `package-lock.json`
- `src/components/graphics.ts`, `workspace-nav.tsx`
- `src/components/rack-viewer.tsx`, `rack/rack-experience.tsx`, `rack/rack-scene.tsx`, `rack/ground-tools.tsx`, `rack/rack-overlay-anchor.tsx`
- `src/components/sand-portrait.tsx`, `portrait-composition.ts`
- `src/components/topographic-background.tsx`, `topography/contour-field.ts`
- `src/components/honeycomb-grid.tsx`, `honeycomb-grid.css`, `project-container-motion.ts`
- `src/components/projects-transition.tsx`, `project-swarm.ts`
- `docs/performance-audit.md`

## Before and after

Each cell gives the baseline followed by the final build. Time is in milliseconds. CPU is main-thread task time divided by wall time, not whole-system CPU. Heap figures are live JS heap snapshots without forced collection. They can vary with garbage collection.

| Scene | Median frame | p95 frame | Long tasks | WebGL clears | CPU % | JS heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop rack | 17 / 17 | 17 / 17 | 0 / 0 | 151 / 75 | 34 / 26 | 23 / 27 |
| Desktop About | 17 / 17 | 18 / 18 | 0 / 0 | 269 / 121 | 80 / 44 | 19 / 21 |
| Desktop Skills | 17 / 17 | 33 / 33 | 0 / 0 | 136 / 0 | 82 / 69 | 27 / 22 |
| Desktop swarm | 17 / 17 | 18 / 18 | 0 / 0 | 157 / 0 | 75 / 44 | 17 / 24 |
| Desktop Contact | 17 / 17 | 17 / 18 | 0 / 0 | 150 / 0 | 23 / 12 | 27 / 24 |
| Mobile rack | 17 / 17 | 17 / 17 | 0 / 1 | 150 / 71 | 48 / 41 | 26 / 18 |
| Mobile About | 133 / 17 | 283 / 17 | 2 / 0 | 44 / 112 | 32 / 31 | 18 / 17 |
| Mobile Skills | 150 / 17 | 167 / 33 | 0 / 0 | 17 / 0 | 17 / 83 | 20 / 18 |
| Mobile swarm | 166 / 17 | 168 / 17 | 0 / 0 | 16 / 0 | 16 / 22 | 22 / 20 |
| Mobile Contact | 100 / 17 | 167 / 17 | 17 / 0 | 28 / 0 | 100 / 16 | 25 / 21 |

The throttled browser delivered far more callbacks at Skills and the swarm, but its main thread also spent more time busy there. Skills is the main remaining CPU concern. Desktop frame timing was already mostly near 17 ms and did not materially change. The test observed one long task during the final mobile rack sample. WebGL clears at About include the visible portrait's assembly. Zero clears at the other three scenes are expected because their effects use SVG, CSS or Canvas 2D.

The contour backing surface went from 1280 x 5661 to 1280 x 1200 on desktop and 780 x 12653 to 488 x 1655 in mobile emulation. A single four-byte-per-pixel mobile buffer would use about 37.6 MiB before and 3.1 MiB after. This is a calculated surface size. Actual GPU memory, compositor copies, VRAM pressure and GPU utilization weren't exposed.

| Startup measurement | Before | After |
| --- | ---: | ---: |
| All emitted JS chunks | 17 | 12 |
| All emitted JS bytes | 2,011,715 | 1,857,946 |
| Largest JS chunk bytes | 749,723 | 749,723 |
| Desktop JS sampled, decoded / encoded KiB | 1790 / 534 | 1694 / 496 |
| Mobile JS sampled, decoded / encoded KiB | 1790 / 534 | 674 / 217 |
| Desktop startup long tasks | 6 | 5 |
| Mobile startup long tasks | 6 | 4 |
| Desktop early LCP candidate ms | 768 | 776 |
| Mobile early LCP candidate ms | 1316 | 2328 |
| Desktop cumulative layout shift through navigation | 0.013 | 0 |
| Mobile cumulative layout shift through navigation | 0 | 0 |
| Desktop Skip intro interaction ms | 240 | 128 |
| Mobile Skip intro interaction ms | 160 | 184 |

The early mobile LCP candidate and the mobile skip event regressed in this sample. The JS sample captures deferral as well as code removal. The rack still needs its 3D dependencies once the gate is ready. The longest observed Event Timing duration with a nonzero interaction ID is a lab interaction proxy. It cannot establish field INP across visits.

### Lighthouse mobile navigation

| Metric | Before | After |
| --- | ---: | ---: |
| Performance score | 47 | 70 |
| First Contentful Paint | 1068 ms | 1070 ms |
| Largest Contentful Paint | 6235 ms | 3784 ms |
| Total Blocking Time | 2792 ms | 707 ms |
| Cumulative Layout Shift | 0 | 0 |
| Transferred bytes | 801,330 | 406,339 |
| JS boot time | 3642 ms | 1298 ms |
| Main-thread work | 7638 ms | 4486 ms |

Lighthouse uses a different loading window and throttling model from the scripted desktop and mobile interaction samples. Its LCP result describes the entrance. The result does not predict portrait or WebGL interaction latency. The single-run scores are directional.

## Interaction and lifecycle checks

- Production build, TypeScript and ESLint passed. Used Chrome DevTools Protocol performance counters, browser observers and a separate Performance trace for interaction checks.
- With every other animation callback delivered, simulating approximately 30 FPS on a 60 Hz browser, Auto moved from Balanced to Performance once. It stayed there during the observed sequence. This is a short simulation, not a sustained thermal test.
- The Skills light advanced from one tile to the next. A container opened and closed, the swarm ran, and clicking Projects cleared the overlay with the first card 256 px from the top. High, Balanced, Performance and Minimal each applied and saved. Minimal survived a reload. With reduced motion, the long pin was removed and Contact remained reachable.
- Listener counts across the five scenes went from 540 to 544 on baseline desktop and 552 to 557 after optimization. They include lazy mounts. One pass cannot rule out slow leaks. Heap usage did not consistently decrease.
- A separate keyboard test picked up and inserted the SSH key, completed the cinematic, zoomed the live rack, and reached the grayscale portrait. Three pointer passes over the portrait held steady at 589 listeners and 3212 DOM nodes with heap readings of 27, 32 and 25 MiB.

## Recommended follow-up

1. Capture field INP, LCP and CLS with consent on the deployed site. Repeat cold and warm runs on physical integrated graphics and an older phone. Include full gate entry, skipping while the rack is loading, and a sustained 30 FPS test.
2. Profile the mobile Skills section's SVG stroke and filter paint cost on those devices. Check the cost of the contour blend behind it before reducing the light's detail.
3. Investigate the mobile skip regression and split more of the 749,723-byte 3D chunk only if the cinematic can still start on time. Compare several runs at consistent CPU and network settings.
4. Track repeated route entry, context loss, WebGL resource counts and heap snapshots during a longer session. Consider moving portrait sampling to a worker if it shows up in field traces.
