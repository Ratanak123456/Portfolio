"use client";

import { graphics, profiles, subscribeGraphics } from "./graphics";
import { useEffect, useRef } from "react";
import {
  assembleParticles, assemblyDuration, generatePortraitParticles, moveParticles, portraitHeight,
  portraitWidth, settleParticles, type PortraitParticles, type PortraitPointer, type PortraitViewport,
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
    const pointer: PortraitPointer = { x: 0, y: 0, startX: 0, startY: 0, velocityX: 0, velocityY: 0, strength: 0 };
    let pointerId: number | null = null;
    let lastPointerTime = -Infinity;
    let lastPointerStamp = -Infinity;
    let pointerUpdated = false;
    let renderer: PortraitRenderer | null = null;
    let createFallback: typeof import("./portrait-renderer").createCanvasPortrait;
    let particles: PortraitParticles | null = null;
    let count = budget;
    let maxDpr = cores <= 4 ? 1.35 : 1.75;
    let viewport: PortraitViewport | null = null;
    const stationary = () => motion.matches || graphics() === profiles.Minimal;
    let darkPaper = false;
    let frame = 0;
    let lastTime = 0;
    let elapsed = 0;
    let moving = false;
    let disposed = false;
    let visible = typeof IntersectionObserver === "undefined";
    let entered = visible;

    function schedule() {
      if (!frame && renderer && !document.hidden && visible) {
        frame = requestAnimationFrame(paint);
      }
    }

    function paint(time: number) {
      frame = 0;
      if (!renderer || !particles || !visible || document.hidden) return;
      const delta = lastTime ? (time - lastTime) / 1000 : moving && elapsed >= assemblyDuration ? 1 / 60 : 0;
      lastTime = time;
      const dt = Math.min(.05, delta);
      if (!pointerUpdated && pointer.strength > 0 && time - lastPointerTime > 24) {
        const idle = Math.min(dt, (time - lastPointerTime - 24) / 1000);
        const decay = Math.exp(-13 * idle);
        pointer.strength *= decay;
        pointer.velocityX *= decay;
        pointer.velocityY *= decay;
        if (pointer.strength < .006) pointer.strength = 0;
      }
      pointerUpdated = false;

      if (stationary()) {
        settleParticles(particles, count);
        elapsed = assemblyDuration;
        moving = false;
      } else if (visible && entered && elapsed < assemblyDuration) {
        elapsed = Math.min(assemblyDuration, elapsed + Math.min(.12, delta));
        assembleParticles(particles, elapsed, count);
        moving = pointer.strength > 0;
      } else if (visible && entered && moving && dt > 0 && viewport) {
        moving = moveParticles(particles, pointer, viewport, dt, time / 1000, count) || pointer.strength > 0;
      }

      pointer.startX = pointer.x;
      pointer.startY = pointer.y;
      renderer.draw(count, darkPaper);
      if (visible && entered && !stationary() && (elapsed < assemblyDuration || moving)) schedule();
      else lastTime = 0;
    }

    function resize() {
      if (!figure || !renderer) return;
      const width = figure.clientWidth;
      const height = figure.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const sideRoom = (document.documentElement.clientWidth - width) / 2;
      const paddingX = Math.max(0, Math.min(184, Math.floor(sideRoom)));
      const paddingY = Math.min(184, Math.round(width * .36));
      if (width === viewport?.width && height === viewport.height && dpr === viewport.dpr && paddingX === viewport.paddingX) return;
      viewport = { width, height, paddingX, paddingY, dpr };
      figure.style.setProperty("--sand-padding-x", `${paddingX}px`);
      figure.style.setProperty("--sand-padding-y", `${paddingY}px`);
      renderer.resize(viewport);
      schedule();
    }

    function applyQuality() {
      if (!renderer || !particles) return;
      const cpu = renderer.kind === "canvas";
      const previous = count;
      count = Math.min(cpu ? (coarsePointer ? 35000 : 47000) : budget,
        Math.round(particles.count * graphics().grains));
      // The sampler already ranks facial detail first. Only newly enabled
      // grains need initializing after a promotion.
      if (count > previous && elapsed >= assemblyDuration) settleParticles(particles, count, previous);
      maxDpr = Math.min(cpu ? 1.4 : 1.75, graphics().dpr);
      resize();
      redraw();
    }

    function switchToCanvas() {
      if (!fallback || !webgl || !particles || renderer?.kind === "canvas") return;
      renderer?.dispose();
      renderer = createFallback(fallback, particles);
      if (!renderer) return;
      count = Math.min(count, coarsePointer ? 35000 : 47000);
      maxDpr = Math.min(maxDpr, 1.4);
      viewport = null;
      webgl.hidden = true;
      fallback.hidden = false;
      applyQuality();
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
      if (renderer) applyQuality();
      else switchToCanvas();
    }

    function track(event: PointerEvent) {
      if (!figure || !visible || !entered || stationary() || !event.isPrimary) return;
      if (event.pointerType === "touch" && event.type !== "pointerdown" && event.pointerId !== pointerId) return;
      const rect = figure.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        release(event);
        return;
      }
      const nextX = x * portraitWidth;
      const nextY = y * portraitHeight;
      const now = performance.now();
      const elapsedSincePointer = (event.timeStamp - lastPointerStamp) / 1000;
      const continuing = event.pointerId === pointerId && elapsedSincePointer < .12;
      if (continuing) {
        const interval = Math.max(.006, elapsedSincePointer);
        const vx = (nextX - pointer.x) / interval;
        const vy = (nextY - pointer.y) / interval;
        const speed = Math.hypot(vx, vy);
        const limit = Math.min(1, 2600 * portraitWidth / (rect.width * Math.max(1, speed)));
        const blend = 1 - Math.exp(-interval / .027);
        pointer.velocityX += (vx * limit - pointer.velocityX) * blend;
        pointer.velocityY += (vy * limit - pointer.velocityY) * blend;
      } else {
        pointer.startX = nextX;
        pointer.startY = nextY;
        pointer.velocityX = pointer.velocityY = 0;
      }
      pointerId = event.pointerId;
      pointer.x = nextX;
      pointer.y = nextY;
      lastPointerTime = now;
      lastPointerStamp = event.timeStamp;
      pointerUpdated = true;
      pointer.strength = event.pointerType === "touch" ? .78 : (continuing ? 1 : .44);
      moving = true;
      schedule();
    }

    function clearPointer() {
      moving ||= pointer.strength > 0;
      pointerId = null;
      lastPointerTime = -Infinity;
      lastPointerStamp = -Infinity;
      pointerUpdated = false;
      pointer.strength = 0;
      pointer.velocityX = pointer.velocityY = 0;
    }

    function release(event: PointerEvent) {
      if (event.pointerId !== pointerId || (event.type === "pointerup" && event.pointerType === "mouse")) return;
      pointerId = null;
      lastPointerTime = -Infinity;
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

    let near = false, started = false;
    const home = figure.closest("[data-ssh-home]");
    const load = () => {
      if (started || !near || figure.closest("[inert]")) return;
      started = true;
      approach?.disconnect();
      gate.disconnect();
      void prepare();
    };
    const gate = new MutationObserver(load);
    if (home) gate.observe(home, { attributes: true, attributeFilter: ["inert"] });
    const approach = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      load();
    }, { rootMargin: "300px" });
    const unsubscribe = subscribeGraphics(applyQuality);
    const visibility = approach && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      entered ||= visible && entry.intersectionRatio >= .12;
      if (!visible) pause();
      else schedule();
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
      gate.disconnect();
      unsubscribe();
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
