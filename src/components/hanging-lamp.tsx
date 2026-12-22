"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { graphics, profiles } from "./graphics";
import { followSystem, isDark, setDark, subscribeTheme } from "./theme";
import "./hanging-lamp.css";

export function HangingLamp() {
  const button = useRef<HTMLButtonElement>(null);
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);
  useEffect(followSystem, []);

  useEffect(() => {
    const lamp = button.current!;
    const chain = lamp.querySelector<SVGPathElement>(".lamp-chain")!;
    const handle = lamp.querySelector<SVGGElement>(".lamp-grip")!;
    const bulb = lamp.querySelector<SVGCircleElement>(".lamp-bulb")!;
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let pointer: number | null = null;
    let startX = 0, startY = 0, scale = 1, moved = false, fired = false;
    let x = 0, y = 0, vx = 0, vy = 0, last = 0, frame = 0;
    let transition: ViewTransition | undefined;
    let cleanup = 0;

    function draw() {
      chain.setAttribute("d", `M53 65 Q${53 + x * .25} ${89 + y / 2} ${53 + x} ${113 + y}`);
      handle.setAttribute("transform", `translate(${53 + x} ${113 + y}) rotate(${-x})`);
    }

    function spring(time: number) {
      let remaining = Math.min(.064, Math.max(0, time - last) / 1000);
      last = time;
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 120);
        vx -= (130 * x + 8 * vx) * dt;
        vy -= (360 * y + 20 * vy) * dt;
        x += vx * dt;
        y += vy * dt;
        remaining -= dt;
      }
      if (Math.abs(x) + Math.abs(y) + .1 * (Math.abs(vx) + Math.abs(vy)) < .12 || reduced.matches) {
        x = y = vx = vy = frame = 0;
      } else frame = requestAnimationFrame(spring);
      draw();
    }

    function release() {
      lamp.removeAttribute("data-pulling");
      lamp.removeAttribute("data-clicked");
      last = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(spring);
    }

    function toggle() {
      const next = !isDark();
      const quality = graphics();
      if (reduced.matches || !document.startViewTransition ||
          quality === profiles.Performance || quality === profiles.Minimal) {
        if (!reduced.matches) {
          root.dataset.lampFade = "";
          clearTimeout(cleanup);
          cleanup = window.setTimeout(() => delete root.dataset.lampFade, 450);
        }
        setDark(next);
        return;
      }
      const rect = bulb.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
      root.style.setProperty("--lamp-origin", `${cx}px ${cy}px`);
      root.style.setProperty("--lamp-radius", `${Math.ceil(radius)}px`);
      root.dataset.lampReveal = next ? "off" : "on";
      transition?.skipTransition();
      const current = document.startViewTransition(() => setDark(next));
      transition = current;
      void current.ready.catch(() => {});
      void current.finished.finally(() => {
        if (transition !== current) return;
        transition = undefined;
        delete root.dataset.lampReveal;
        root.style.removeProperty("--lamp-origin");
        root.style.removeProperty("--lamp-radius");
      });
    }

    function down(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      lamp.setPointerCapture(pointer);
      cancelAnimationFrame(frame);
      startX = event.clientX;
      startY = event.clientY;
      scale = lamp.clientWidth / 80;
      vx = vy = 0;
      fired = moved = false;
      lamp.dataset.pulling = "";
    }
    function move(event: PointerEvent) {
      if (event.pointerId !== pointer) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      moved ||= Math.hypot(dx, dy) >= 5;
      if (!moved) return;
      x = 21 * Math.tanh(dx / (scale * 32));
      y = 60 * (1 - Math.exp(-Math.max(0, dy) / (60 * scale)));
      if (!fired && dy >= Math.max(27, 42 * scale)) {
        fired = true;
        lamp.dataset.clicked = "";
        toggle();
      }
      if (fired) y = Math.max(0, y - 3);
      draw();
    }
    function up(event: PointerEvent) {
      if (pointer !== event.pointerId) return;
      if (event.type === "pointerup") move(event);
      pointer = null;
      release();
    }
    function click(event: MouseEvent) {
      // A captured drag can generate a click even when released outside.
      if (pointer !== null || (event.detail > 0 && (moved || fired))) return;
      if (!reduced.matches) {
        y = 17;
        vx = -24;
        draw();
        release();
      }
      toggle();
    }
    lamp.addEventListener("pointerdown", down);
    lamp.addEventListener("pointermove", move);
    lamp.addEventListener("pointerup", up);
    lamp.addEventListener("pointercancel", up);
    lamp.addEventListener("lostpointercapture", up);
    lamp.addEventListener("click", click);
    return () => {
      lamp.removeEventListener("pointerdown", down);
      lamp.removeEventListener("pointermove", move);
      lamp.removeEventListener("pointerup", up);
      lamp.removeEventListener("pointercancel", up);
      lamp.removeEventListener("lostpointercapture", up);
      lamp.removeEventListener("click", click);
      cancelAnimationFrame(frame);
      clearTimeout(cleanup);
      delete root.dataset.lampFade;
      transition?.skipTransition();
    };
  }, []);

  return <button type="button" ref={button} className="hanging-lamp" role="switch"
    aria-label="Light mode" aria-checked={!dark} title="Pull the chain or click to switch lighting">
    <svg viewBox="0 0 80 132" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="lamp-enamel">
          <stop stopColor="var(--shade-edge)" />
          <stop offset=".34" stopColor="var(--shade-highlight)" />
          <stop offset=".72" stopColor="var(--shade)" />
          <stop offset="1" stopColor="var(--shade-edge)" />
        </linearGradient>
        <radialGradient id="lamp-beam" cx=".5" cy="0" r=".85">
          <stop stopColor="#ffc65f" stopOpacity=".52" />
          <stop offset="1" stopColor="#ffcf7c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lamp-light">
          <stop stopColor="#ffce6b" stopOpacity=".56" />
          <stop offset="1" stopColor="#ffca62" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g stroke="var(--lamp-line)" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M40 0V33" strokeWidth="3" />
        <path d="M27 -2H53L51 4Q50 6 47 6H33Q30 6 29 4Z" fill="#272729" />
        <rect x="34" y="28" width="12" height="11" rx="3" fill="#292929" />
        <path d="M35 32H45" stroke="#f6b94f"/>
        <path d="M10 62C20 56 16 38 36 35H44C64 38 60 56 70 62L71 65H9Z" fill="url(#lamp-enamel)" />
        <path d="M22 54Q25 42 34 40" stroke="white" opacity=".36" strokeLinecap="round" />
        <ellipse cx="40" cy="65" rx="31" ry="4" fill="var(--lamp-inside)" />
        <circle className="lamp-bulb" cx="40" cy="67" r="6" fill="var(--bulb)" strokeWidth="1" />
      </g>
      <g className="lamp-warmth">
        <path d="M11 66H69L96 136H-16Z" fill="url(#lamp-beam)" />
        <ellipse cx="40" cy="69" rx="29" ry="18" fill="url(#lamp-light)" />
      </g>
      <path className="lamp-chain" d="M53 65V113" stroke="var(--lamp-line)" strokeWidth="2.7" strokeLinecap="round" strokeDasharray=".6 4" />
      <g className="lamp-grip" transform="translate(53 113)" stroke="var(--lamp-line)" strokeWidth="1.4">
        <rect x="-3" y="-4" width="6" height="5" rx="1.4" fill="#292929" />
        <path d="M-3 0H3L5 9Q5 12 0 12Q-5 12 -5 9Z" fill="#f6b94f" />
        <path d="M-1 2L-2 8" stroke="#fff5cf" strokeLinecap="round" />
      </g>
    </svg>
  </button>;
}
