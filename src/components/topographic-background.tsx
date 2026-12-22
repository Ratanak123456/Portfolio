"use client";

import { isDark, subscribeTheme } from "./theme";
import { graphics, observeScene, subscribeGraphics } from "./graphics";
import { useEffect, useRef } from "react";
import { CONTOUR_COUNT, createTerrain, deformTerrain, traceContours, type TerrainGrid } from "./topography/contour-field";

export function TopographicBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current, section = canvas?.closest<HTMLElement>("[data-contour-surface], section");
    const context = canvas?.getContext("2d");
    if (!canvas || !section || !context) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(any-hover: hover) and (any-pointer: fine)");
    let width = 0, height = 0, dpr = 1, grid: TerrainGrid;
    const paths: (Path2D | undefined)[] = new Array(CONTOUR_COUNT);
    let origin = -1, band = 0;
    let visible = false, frame = 0, previousTime: number | null = null, elapsed = 0, lastMove = -Infinity;
    let inside = false, strength = 0, x = 0, y = 0, targetX = 0, targetY = 0;
    const interactive = () => fine.matches && !reduced.matches && graphics().terrain > 0;
    const stop = () => { cancelAnimationFrame(frame); frame = 0; previousTime = null; };
    const wake = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint);
    };
    function paint(time: number) {
      frame = 0;
      if (!visible || document.hidden || !grid) return;
      const fps = reduced.matches ? 0 : graphics().terrain;
      if (fps) wake();
      // Keep one overscanned strip in world coordinates. Scrolling inside
      // the buffer needs no canvas relocation or terrain regeneration.
      const top = -section!.getBoundingClientRect().top;
      const next = Math.max(0, Math.min(height - band, Math.floor(top - 240)));
      const shift = origin < 0 || Math.abs(next - origin) >= 160;
      if (!shift && !fps && previousTime !== null) return;
      if (!shift && fps && previousTime !== null && time - previousTime < 1000 / fps - 1) return;
      if (shift) {
        origin = next;
        canvas!.style.transform = "translateY(" + origin + "px)";
        canvas!.style.maskImage = origin >= 240 ? "none" :
          "linear-gradient(to bottom, transparent " + (-origin) + "px, #000 " + (240 - origin) + "px)";
      }
      const dt = previousTime === null ? 0 : Math.min(100, time - previousTime);
      previousTime = time;
      if (fps) elapsed += dt / 1000;
      const follow = 1 - Math.exp(-dt / 75);
      x += (targetX - x) * follow; y += (targetY - y) * follow;
      // A small local pointer nudge sits beneath the autonomous morphing.
      // Leaving releases only this influence; idle evolution keeps going.
      const destination = inside && interactive() && time - lastMove < 180 ? .18 : 0;
      strength += (destination - strength) * (1 - Math.exp(-dt / 155));
      if (Math.abs(destination - strength) < .001) strength = destination;
      if (Math.abs(targetX - x) < .05) x = targetX;
      if (Math.abs(targetY - y) < .05) y = targetY;
      deformTerrain(grid, { x, y, radius: Math.max(260, Math.min(360, width * .25)), strength }, reduced.matches ? 0 : elapsed);
      paths.fill(undefined);
      traceContours(grid, (level, ax, ay, bx, by) => {
        const path = paths[level] ?? (paths[level] = new Path2D());
        path.moveTo(ax, ay); path.lineTo(bx, by);
      }, origin, origin + band);
      context!.setTransform(dpr, 0, 0, dpr, 0, -origin * dpr);
      context!.clearRect(0, origin, width, band);
      context!.lineWidth = .8;
      context!.lineCap = "round";
      // Difference blending gives this same field dark ink on white and light
      // ink on black. Its world coordinates and clock survive the handoff.
      const ink = section!.hasAttribute("data-contour-surface") || isDark() ? "255, 255, 255" : "0, 0, 0";
      paths.forEach((path, level) => {
        if (!path) return;
        context!.strokeStyle = `rgba(${ink}, ${level % 5 === 0 ? .105 : .075})`;
        context!.stroke(path);
      });

    }
    const reset = () => { inside = false; strength = 0; lastMove = -Infinity; };
    const scroll = () => { if (reduced.matches || !graphics().terrain) wake(); };
    const resize = () => {
      const rect = section.getBoundingClientRect();
      const nextDpr = Math.min(window.devicePixelRatio || 1, graphics().dpr);
      const nextBand = Math.min(rect.height, innerHeight + 480);
      if (width === rect.width && height === rect.height && dpr === nextDpr && band === nextBand) return;
      if (!grid || width !== rect.width || height !== rect.height) grid = createTerrain(rect.width, rect.height);
      width = rect.width; height = rect.height; dpr = nextDpr;
      band = nextBand;
      origin = -1;
      canvas.style.height = band + "px";
      canvas.width = Math.ceil(width * dpr); canvas.height = Math.ceil(band * dpr);
      reset(); wake();
    };
    const move = (event: PointerEvent) => {
      if (!interactive() || event.pointerType === "touch") return;
      const rect = section.getBoundingClientRect();
      targetX = event.clientX - rect.left; targetY = event.clientY - rect.top;
      if (!inside) { x = targetX; y = targetY; }
      inside = true; lastMove = performance.now(); wake();
    };
    const leave = () => { inside = false; wake(); };
    const media = () => { previousTime = null; if (!interactive()) reset(); wake(); };
    const unwatch = observeScene(section, active => {
      visible = active;
      if (active) wake();
      else { stop(); reset(); }
    });
    const unsubscribeTheme = subscribeTheme(media);
    const unsubscribe = subscribeGraphics(() => { resize(); media(); });
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(section); resize();
    // Let pointer movement over the portrait reach the shared terrain surface.
    section.addEventListener("pointermove", move, { passive: true });
    section.addEventListener("pointerleave", leave, { passive: true });
    section.addEventListener("pointercancel", leave, { passive: true });
    [reduced, fine].forEach(query => query.addEventListener("change", media));
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      stop(); unwatch(); unsubscribe(); unsubscribeTheme(); resizeObserver.disconnect();
      section.removeEventListener("pointermove", move);
      section.removeEventListener("pointerleave", leave);
      section.removeEventListener("pointercancel", leave);
      [reduced, fine].forEach(query => query.removeEventListener("change", media));
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} className="about-topography" aria-hidden="true" />;
}
