# About Me and Skills catalog

The About Me portrait samples the transparent WebP derived from `public/My_Pic/me.svg` in an off-screen canvas. The visible canvas draws monochrome grains across the cutout, with their positions, tones and density taken from the source pixels. On wider screens the portrait sits alongside the greeting and bio. On mobile it sits between them.

`SandPortrait` prepares near the viewport and starts its one-time assembly when the portrait enters view. Three.js draws the grains in a single point cloud, with Canvas 2D available when WebGL is unavailable. Pointer and touch input repel nearby grains, and damped springs return them to their targets. The portrait pauses off-screen and draws at rest with reduced motion. Its transparent canvas shares About’s topographic background.

## Skills catalog

`src/components/skills-catalog.tsx` replaces the previous Tech Stack block in place, below the portrait and bio. It lists the six supplied groups as 37 informational logo/name labels, with Kubernetes in a separate Currently learning row. The grid has three columns from 1024px, two from 640px, and one below 640px. Corner brackets and translucent label backgrounds keep the existing contours visible. Labels wrap naturally, allow long names to break when necessary, and retain text if an image fails.

The component stays server-rendered and adds no animation lifecycle. The existing single section-wide canvas and its ResizeObserver cover the expanded section. Its autonomous terrain clock runs whenever About is visible, including when the pointer is outside About; reduced motion still freezes it.

Local assets and attribution are in `public/tech/README.md` and `public/tech/sources.json`. Dark marks use a contrast filter that preserves interior detail, and selected multicolor marks use a small white backing. Docker Compose and Docker Hub share the Docker whale; Spring Data JPA uses the Spring mark; SQL uses a generic database symbol.

Run `tests/skills-catalog.browser.cjs` with `PLAYWRIGHT_MODULE` pointing to an installed Playwright module and `BASE_URL` set to the preview server. It checks desktop, tablet, and narrow phones in both themes, visible logo pixels, clipping, enlarged text wrapping, image failure fallback, the single canvas, and autonomous animation with the pointer outside About. Screenshots and results go to `verification/skills-catalog`. The existing rack/About browser check also verifies the catalog while exercising the gate, doors, navbar, and server controls.
