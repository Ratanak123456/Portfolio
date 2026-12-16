"use client";

import { useEffect, useRef } from "react";
import {
  assembleParticles, assemblyDuration, generatePortraitParticles, moveParticles, portraitHeight,
  portraitWidth, settleParticles, type PortraitParticles, type PortraitPointer,
} from "./portrait-composition";
import type { PortraitRenderer } from "./portrait-renderer";
import "./sand-portrait.css";

const portraitSource = "/portraits/saren-ratanak.webp";

export function SandPortrait() {
  const stage = useRef<HTMLElement>(null);
  const webglCanvas = useRef<HTMLCanvasElement>(null);
  const fallbackCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const figure = stage.current;
    const webgl = webglCanvas.current;
    const fallback = fallbackCanvas.current;
    if (!figure || !webgl || !fallback) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const theme = matchMedia("(prefers-color-scheme: dark)");
    const coarsePointer = matchMedia("(pointer: coarse)").matches;
    const cores = navigator.hardwareConcurrency || 4;
    const budget = coarsePointer ? (cores <= 4 ? 46000 : 60000) : (cores <= 4 ? 73000 : 100000);
    const pointer: PortraitPointer = { x: 0, y: 0, strength: 0 };
    let pointerId: number | null = null;
    let renderer: PortraitRenderer | null = null;
    let createFallback: typeof import("./portrait-renderer").createCanvasPortrait;
    let particles: PortraitParticles | null = null;
    let count = budget;
    let maxDpr = cores <= 4 ? 1.35 : 1.75;
    let width = 0;
    let height = 0;
    let dpr = 0;
    let slowFrames = 0;
    let darkPaper = false;
    let frame = 0;
    let lastTime = 0;
    let elapsed = 0;
    let moving = false;
    let dirty = false;
    let disposed = false;
    let visible = typeof IntersectionObserver === "undefined";
    let entered = visible;

    function schedule() {
      if (!frame && renderer && !document.hidden && (visible || dirty)) {
        frame = requestAnimationFrame(paint);
      }
    }

    function paint(time: number) {
      frame = 0;
      if (!renderer || !particles || document.hidden) return;
      const delta = lastTime ? (time - lastTime) / 1000 : 0;
      lastTime = time;

      if (motion.matches) {
        settleParticles(particles, count);
        elapsed = assemblyDuration;
        moving = false;
      } else if (visible && entered && elapsed < assemblyDuration) {
        elapsed = Math.min(assemblyDuration, elapsed + Math.min(.12, delta));
        assembleParticles(particles, elapsed, count);
        if (elapsed > .22 && elapsed < 1.8) {
          slowFrames = delta > .029 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
          const minimum = renderer.kind === "canvas" ? 26000 : coarsePointer ? 34000 : 48000;
          if (slowFrames >= 9 && count > minimum) {
            count = Math.max(minimum, Math.round(count * .85));
            maxDpr = Math.max(1, maxDpr * .87);
            slowFrames = 0;
            resize();
          }
        }
        moving = pointer.strength > 0;
      } else if (visible && entered && moving && delta > 0) {
        moving = moveParticles(particles, pointer, Math.min(.032, delta), count);
      }

      renderer.draw(count, darkPaper);
      dirty = false;
      if (visible && entered && !motion.matches && (elapsed < assemblyDuration || moving)) schedule();
      else lastTime = 0;
    }

    function resize() {
      if (!figure || !renderer) return;
      const nextWidth = figure.clientWidth;
      const nextHeight = figure.clientHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height && nextDpr === dpr)) return;
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      renderer.resize(width, height, dpr);
      dirty = true;
      schedule();
    }

    function switchToCanvas() {
      if (!fallback || !webgl || !particles || renderer?.kind === "canvas") return;
      renderer?.dispose();
      renderer = createFallback(fallback, particles);
      if (!renderer) return;
      count = Math.min(count, coarsePointer ? 35000 : 47000);
      maxDpr = Math.min(maxDpr, 1.4);
      width = 0;
      webgl.hidden = true;
      fallback.hidden = false;
      resize();
    }

    async function prepare() {
      const image = new Image();
      image.src = portraitSource;
      const [module, decoded] = await Promise.all([
        import("./portrait-renderer"),
        image.decode().then(() => true, () => false),
      ]);
      if (disposed || !decoded || !webgl) return;
      particles = generatePortraitParticles(image, budget);
      if (!particles) return;
      count = particles.count;
      createFallback = module.createCanvasPortrait;
      try {
        renderer = module.createWebGLPortrait(webgl, particles);
      } catch {
        // A context can exist while the driver still fails to initialize Three.js.
      }
      if (renderer) resize();
      else switchToCanvas();
    }

    function track(event: PointerEvent) {
      if (!figure || !visible || !entered || motion.matches || !event.isPrimary) return;
      if (event.pointerType === "touch" && event.type !== "pointerdown" && event.pointerId !== pointerId) return;
      const rect = figure.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        release(event);
        return;
      }
      pointerId = event.pointerId;
      pointer.x = x * portraitWidth;
      pointer.y = y * portraitHeight;
      pointer.strength = event.pointerType === "touch" ? .85 : 1;
      moving = true;
      schedule();
    }

    function clearPointer() {
      moving ||= pointer.strength > 0;
      pointerId = null;
      pointer.strength = 0;
    }

    function release(event: PointerEvent) {
      if (event.pointerId !== pointerId || (event.type === "pointerup" && event.pointerType === "mouse")) return;
      clearPointer();
      schedule();
    }

    function pause() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      clearPointer();
    }

    function onDocumentVisibility() {
      if (document.hidden) pause();
      else schedule();
    }

    function redraw() {
      dirty = true;
      schedule();
    }

    function updatePaperTone() {
      if (!figure) return;
      const channels = getComputedStyle(figure).color.match(/[\d.]+/g)?.map(Number);
      if (channels && channels.length >= 3) {
        darkPaper = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722 < 128;
      }
      redraw();
    }

    function motionChanged() {
      clearPointer();
      redraw();
    }

    const approach = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      approach?.disconnect();
      void prepare();
    }, { rootMargin: "400px" });
    const visibility = approach && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      entered ||= visible && entry.intersectionRatio >= .12;
      if (!visible) pause();
      if (visible || dirty) schedule();
    }, { threshold: [0, .12] });
    const dimensions = new ResizeObserver(resize);

    approach?.observe(figure);
    visibility?.observe(figure);
    dimensions.observe(figure);
    updatePaperTone();
    if (!approach) void prepare();
    window.addEventListener("resize", resize);
    figure.addEventListener("pointerdown", track, { passive: true });
    figure.addEventListener("pointermove", track, { passive: true });
    figure.addEventListener("pointerleave", release);
    figure.addEventListener("pointerup", release);
    figure.addEventListener("pointercancel", release);
    webgl.addEventListener("webglcontextlost", switchToCanvas);
    document.addEventListener("visibilitychange", onDocumentVisibility);
    motion.addEventListener("change", motionChanged);
    theme.addEventListener("change", updatePaperTone);

    return () => {
      disposed = true;
      pause();
      approach?.disconnect();
      visibility?.disconnect();
      dimensions.disconnect();
      window.removeEventListener("resize", resize);
      figure.removeEventListener("pointerdown", track);
      figure.removeEventListener("pointermove", track);
      figure.removeEventListener("pointerleave", release);
      figure.removeEventListener("pointerup", release);
      figure.removeEventListener("pointercancel", release);
      webgl.removeEventListener("webglcontextlost", switchToCanvas);
      document.removeEventListener("visibilitychange", onDocumentVisibility);
      motion.removeEventListener("change", motionChanged);
      theme.removeEventListener("change", updatePaperTone);
      renderer?.dispose();
      webgl.hidden = false;
      fallback.hidden = true;
    };
  }, []);

  return <figure ref={stage} className="sand-portrait" role="img" aria-label="Black-and-white sand portrait of Saren Ratanak, wearing glasses with his arms crossed.">
    <canvas ref={webglCanvas} className="sand-portrait-canvas" aria-hidden="true" />
    <canvas ref={fallbackCanvas} className="sand-portrait-canvas" aria-hidden="true" hidden />
  </figure>;
}
