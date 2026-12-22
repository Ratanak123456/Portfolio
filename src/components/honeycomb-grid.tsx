"use client";

import { gsap } from "gsap";
import { observeScene } from "./graphics";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Technology } from "@/data/technologies";
import { HexagonTile, perimeter } from "./hexagon-tile";
import "./honeycomb-grid.css";

const halfRootThree = Math.sqrt(3) / 2;
const entrance = { opacity: 0, y: 9, scale: .96 };

function measureHoneycomb(width: number, count: number) {
  const gap = width < 480 ? 5 : 6;
  const capacity = Math.max(3, Math.floor((width + gap) / (80 + gap)));
  // Odd row counts mirror the outer rows. For 22 tiles the exact fits
  // alternate 7/8, 4/5 or 2/3, starting and ending with the shorter row.
  let rows = Array<number>(count).fill(1);
  for (let n = 3; n <= count; n += 2) {
    const short = (count - Math.floor(n / 2)) / n;
    if (Number.isInteger(short) && short + 1 <= capacity) {
      rows = Array.from({ length: n }, (_, row) => short + row % 2);
      break;
    }
  }

  const columns = Math.max(...rows);
  const cellWidth = Math.min(112, (width - (columns - 1) * gap) / columns, Math.max(80, 68 + width * .04));
  const cellHeight = cellWidth / halfRootThree;
  const pitch = cellWidth + gap;
  const rowPitch = columns === 1 ? cellHeight + gap : pitch * halfRootThree;
  const height = (rows.length - 1) * rowPitch + cellHeight;
  const tooltipWidth = Math.min(226, width);
  const points = rows.flatMap((length, row) => {
    const rowWidth = length * cellWidth + (length - 1) * gap;
    const start = (width - rowWidth) / 2;
    return Array.from({ length }, (_, column) => {
      const x = start + column * pitch + cellWidth / 2;
      const y = row * rowPitch + cellHeight / 2;
      const tooltipX = gsap.utils.clamp(tooltipWidth / 2, width - tooltipWidth / 2, x);
      const style = {
        left: x - cellWidth / 2,
        top: y - cellHeight / 2,
        "--hex-tooltip-offset": `${tooltipX - x}px`,
      } as CSSProperties;
      return { x, y, style };
    });
  });
  return { rows, cellWidth, cellHeight, height, tooltipWidth, points };
}

// Row-major indices. Each route closes across a shared edge back to tile 0.
const routes: Record<number, number[]> = {
  3: [0,1,2,3,4,5,6,13,14,21,20,12,11,19,18,10,9,17,16,8,15,7],
  5: [0,1,2,3,7,8,12,11,6,5,10,14,15,16,17,21,20,19,18,13,9,4],
  9: [0,1,3,4,6,8,9,11,13,14,16,18,19,21,20,17,15,12,10,7,5,2],
};

function animateSignal(grid: HTMLElement, layout: ReturnType<typeof measureHoneycomb>) {
  const { rows, points } = layout;
  const route = routes[rows.length];
  if (!route || route.length !== points.length) return;

  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
  const signals = grid.querySelectorAll<SVGGElement>(".honeycomb-signal");
  const animations = new Set<Animation>();
  let started = false;
  let disposed = false;
  let visible = false;
  const sync = () => {
    const running = visible && motion.matches && !grid.hasAttribute("data-interacting");
    if (running && !started) {
      started = true;
      playTile(0, crossing);
    }
    for (const animation of animations) {
      if (animation.playState === "finished") continue;
      if (running) animation.play();
      else animation.pause();
    }
  };

  // Each side spans 100 SVG units, clockwise from the top vertex.
  const lap = 3000;
  const hold = 280;
  const approach = 950;
  const crossing = 280;
  const lapEnd = crossing + lap;
  const departure = lapEnd + hold;
  const step = departure + approach;
  // Only animate the current tile and the outgoing tail. Each lap starts
  // the next tile when the head leaves, before the old tail fades out.
  const period = step + crossing + 360;
  function playTile(i: number, elapsed = 0) {
    const index = route[i];
    const { x, y } = points[index];
    const edge = (neighbor: number) => {
      const point = points[neighbor];
      return 150 + 100 * Math.round(Math.atan2(point.y - y, point.x - x) * 3 / Math.PI);
    };
    const previous = route[(i + route.length - 1) % route.length];
    const next = route[(i + 1) % route.length];
    const start = edge(previous);
    const end = edge(next);
    const distance = (end - start + 900) % 600 - 300;
    // Complete a lap in the same direction as the shorter arc to the exit.
    // Each layer starts at the head. Mirror clockwise laps so the tail
    // always extends behind it, including across the polygon's closing edge.
    const clockwise = distance > 0;
    const entry = clockwise ? start : -start;
    const afterLap = entry + perimeter;
    const exit = afterLap + Math.abs(distance);
    const timing = { duration: period, delay: -elapsed };
    const signal = signals[index];
    const streak = signal.querySelector<SVGGElement>(".honeycomb-streak")!;
    streak.style.transform = clockwise ? "scaleX(-1)" : "none";
    const transfer = signal.querySelector(".honeycomb-transfer")!;
    // Only the head crosses the gap. The tail fades on its original border.
    const bridge = (neighbor: number) => {
      const dx = points[neighbor].x - x;
      const dy = points[neighbor].y - y;
      const pitch = Math.hypot(dx, dy);
      // The polygon is inset by 0.8 viewBox units on each side.
      const scale = (pitch * 100 / layout.cellHeight - 85.00254) / pitch;
      return `translate(${dx * scale}px, ${dy * scale}px)`;
    };
    const accent = (neighbor: number) =>
      signals[neighbor].closest("li")!.style.getPropertyValue("--tile-accent");
    const center = "translate(0px, 0px)";
    transfer.setAttribute("stroke-dashoffset", String(2.5 - end));
    const group = [
      transfer.animate([
        { opacity: 0, transform: center, color: accent(index), offset: 0 },
        { opacity: 0, transform: center, color: accent(index), offset: step / period },
        { opacity: 1, transform: center, color: accent(index), offset: (step + 30) / period },
        { opacity: 1, transform: bridge(next), color: accent(next), offset: (step + crossing - 30) / period },
        { opacity: 0, transform: bridge(next), color: accent(next), offset: (step + crossing) / period },
        { opacity: 0, transform: bridge(next), color: accent(next), offset: 1 },
      ], timing),
      streak.animate([
        { opacity: 0, offset: 0 },
        { opacity: 0, offset: (crossing - 60) / period },
        { opacity: 1, offset: (crossing + 380) / period },
        { opacity: 1, offset: step / period },
        { opacity: 0, offset: 1 },
      ], timing),
      streak.animate([
        { strokeDashoffset: String(entry), offset: 0 },
        { strokeDashoffset: String(entry), offset: crossing / step, easing: "cubic-bezier(.3, .25, .7, .95)" },
        { strokeDashoffset: String(afterLap), offset: lapEnd / step },
        { strokeDashoffset: String(afterLap), offset: departure / step, easing: "ease-in-out" },
        { strokeDashoffset: String(exit), offset: 1 },
      ], { ...timing, duration: step, fill: "forwards" }),
    ];
    group.forEach(animation => animations.add(animation));
    group[2].onfinish = () => {
      if (disposed) return;
      playTile((i + 1) % route.length);
      sync();
    };
    group[1].onfinish = () => {
      for (const animation of group) {
        animations.delete(animation);
        animation.cancel();
      }
    };
  }

  const unwatch = observeScene(grid, active => {
    visible = active;
    sync();
  });
  const interaction = new MutationObserver(sync);
  interaction.observe(grid, { attributes: true, attributeFilter: ["data-interacting"] });
  motion.addEventListener("change", sync);
  sync();
  return () => {
    disposed = true;
    unwatch();
    interaction.disconnect();
    motion.removeEventListener("change", sync);
    animations.forEach(animation => animation.cancel());
  };
}

function tileIndex(target: EventTarget | null) {
  const tile = target instanceof Element ? target.closest<HTMLElement>("[data-tile-index]") : null;
  return tile ? Number(tile.dataset.tileIndex) : null;
}

export function HoneycombGrid({ technologies }: { technologies: readonly Technology[] }) {
  const grid = useRef<HTMLUListElement>(null);
  const entered = useRef(false);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const active = hovered ?? focused ?? pinned;
  const count = technologies.length;
  const layout = useMemo(() => width && count ? measureHoneycomb(width, count) : null, [width, count]);

  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = grid.current;
    if (!element || !layout || entered.current || typeof IntersectionObserver === "undefined") return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    // A restored scroll position can expose the grid before hydration.
    if (motion.matches || element.getBoundingClientRect().top < innerHeight || element.contains(document.activeElement)) {
      entered.current = true;
      return;
    }

    const cells = [...element.querySelectorAll<HTMLElement>(".honeycomb-assembly")];
    const distances = layout.points.map(({ x, y }) => Math.hypot(x - width / 2, y - layout.height / 2));
    const nearest = Math.min(...distances);
    const range = Math.max(1, Math.max(...distances) - nearest);
    let tween: gsap.core.Tween | undefined;

    const settle = () => {
      entered.current = true;
      observer.disconnect();
      tween?.kill();
      gsap.set(cells, { clearProps: "opacity,transform" });
    };
    const threshold = Math.min(.5, innerHeight * .32 / layout.height);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < threshold || entered.current) return;
      entered.current = true;
      observer.disconnect();
      tween = gsap.to(cells, {
        opacity: 1, y: 0, scale: 1, duration: .38, ease: "power2.out",
        stagger: index => .43 * (distances[index] - nearest) / range,
        clearProps: "opacity,transform",
      });
    }, {
      rootMargin: "0px 0px -40px 0px",
      threshold,
    });
    const onMotionChange = () => { if (motion.matches) settle(); };

    gsap.set(cells, entrance);
    observer.observe(element);
    element.addEventListener("focusin", settle);
    motion.addEventListener("change", onMotionChange);

    return () => {
      observer.disconnect();
      element.removeEventListener("focusin", settle);
      motion.removeEventListener("change", onMotionChange);
      tween?.kill();
      gsap.set(cells, { clearProps: "opacity,transform" });
    };
  }, [layout, width]);

  useEffect(() => {
    if (grid.current && layout) return animateSignal(grid.current, layout);
  }, [layout]);

  useEffect(() => {
    if (active === null) return;
    const dismiss = () => {
      setHovered(null);
      setFocused(null);
      setPinned(null);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) dismiss();
    };
    const outside = (event: PointerEvent) => {
      const cell = event.target instanceof Element ? event.target.closest(".honeycomb-cell") : null;
      if (!cell || !grid.current?.contains(cell)) dismiss();
    };
    document.addEventListener("keydown", keydown);
    document.addEventListener("pointerdown", outside);

    return () => {
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("pointerdown", outside);
    };
  }, [active]);

  return <ul ref={grid} className="honeycomb-grid font-technical" role="list"
    data-interacting={active !== null || undefined}
    aria-label="Technical skills" data-measured={!!layout || undefined}
    onPointerOver={event => {
      if (event.pointerType !== "touch") setHovered(tileIndex(event.target));
    }}
    onPointerOut={event => {
      if (event.pointerType !== "touch") setHovered(tileIndex(event.relatedTarget));
    }}
    onFocus={event => {
      if (event.target.matches(":focus-visible")) setFocused(tileIndex(event.target));
    }}
    onBlur={event => {
      setFocused(null);
      const index = tileIndex(event.target);
      setPinned(current => current === index ? null : current);
    }}
    onClick={event => {
      if (!(event.target instanceof Element) || !event.target.closest(".honeycomb-button")) return;
      const index = tileIndex(event.target);
      setFocused(null);
      setPinned(current => current === index ? null : index);
    }}
    style={layout ? {
      "--hex-width": `${layout.cellWidth}px`,
      "--hex-height": `${layout.cellHeight}px`,
      "--hex-tooltip-width": `${layout.tooltipWidth}px`,
      height: layout.height,
    } as CSSProperties : undefined}>
    {technologies.map((technology, index) =>
      <HexagonTile key={technology.name} technology={technology} index={index} active={active === index}
        hovered={hovered === index}
        hoverOnly={hovered === index && focused !== index && pinned !== index}
        style={layout?.points[index].style} />)}
  </ul>;
}
