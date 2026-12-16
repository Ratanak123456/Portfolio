"use client";

import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Technology } from "@/data/technologies";
import { HexagonTile } from "./hexagon-tile";
import "./honeycomb-grid.css";

const halfRootThree = Math.sqrt(3) / 2;
const entrance = { opacity: 0, y: 9, scale: .96 };

function measureHoneycomb(width: number, count: number) {
  const cellWidth = Math.min(width, 112, Math.max(80, 68 + width * .04));
  const cellHeight = cellWidth / halfRootThree;
  const gap = width < 480 ? 5 : 6;
  const pitch = cellWidth + gap;
  // Each diagonal neighbor is half a pitch away horizontally and one row away vertically.
  const rowPitch = pitch * halfRootThree;
  const columns = Math.max(1, Math.min(count, Math.floor((width + gap) / pitch)));
  const staggered = columns > 1;
  let rowCount = 1;
  while (rowCount * columns - (staggered ? Math.floor(rowCount / 2) : 0) < count) rowCount++;

  const shortFirstCapacity = rowCount * columns - Math.ceil(rowCount / 2);
  const shortFirst = staggered && shortFirstCapacity >= count;
  const rows = Array.from({ length: rowCount }, (_, row) => {
    const inset = staggered ? (row + Number(shortFirst)) % 2 : 0;
    return { length: columns - inset, offset: inset / 2 };
  });

  // Trim the outer rows first, alternating top/bottom and left/right. Trimming
  // always removes a whole lattice position, so diagonal neighbors still align.
  let excess = rows.reduce((total, row) => total + row.length, 0) - count;
  for (let edge = 0; excess > 0; edge++) {
    const depth = Math.floor(edge / 2) % rowCount;
    const fromTop = edge % 2 === 0;
    const row = rows[fromTop ? depth : rowCount - depth - 1];
    if (row.length === 1) continue;
    row.length--;
    if (fromTop) row.offset++;
    excess--;
  }

  const height = (rowCount - 1) * rowPitch + cellHeight;
  const tooltipWidth = Math.min(226, width);
  const points = rows.flatMap(({ length, offset }, row) =>
    Array.from({ length }, (_, column) => {
      const x = (width - (columns - 1) * pitch) / 2 + (column + offset) * pitch;
      const y = row * rowPitch + cellHeight / 2;
      const tooltipX = gsap.utils.clamp(tooltipWidth / 2, width - tooltipWidth / 2, x);
      const style = {
        left: x - cellWidth / 2,
        top: y - cellHeight / 2,
        "--hex-tooltip-offset": `${tooltipX - x}px`,
      } as CSSProperties;
      return { x, y, style };
    }),
  );
  return { cellWidth, cellHeight, height, tooltipWidth, points };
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
        hoverOnly={hovered === index && focused !== index && pinned !== index}
        style={layout?.points[index].style} />)}
  </ul>;
}
