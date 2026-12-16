# About Me and Skills

The About Me portrait samples the transparent WebP derived from `public/My_Pic/me.svg` in an off-screen canvas. The visible canvas draws monochrome grains across the cutout, with their positions, tones and density taken from the source pixels. On wider screens the portrait sits alongside the greeting and bio. On mobile it sits between them.

`SandPortrait` prepares near the viewport and starts its one-time assembly when the portrait enters view. Three.js draws the grains in a single point cloud, with Canvas 2D available when WebGL is unavailable. Pointer and touch input repel nearby grains, and damped springs return them to their targets. The portrait pauses off-screen and draws at rest with reduced motion. Its transparent canvas shares About’s topographic background.

The Skills section uses a measured hexagonal lattice with stationary hit areas. CSS transitions handle the tile lift, shadow and logo crossfades, and brand-colored rims. GSAP handles the one-time entrance on the visual assembly. Technology information and accent colors live in `src/data/technologies.ts`, and local icon attribution is in `public/tech/README.md`.
