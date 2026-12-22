"use client";

import { useSyncExternalStore } from "react";

export const modes = ["Auto", "High", "Balanced", "Performance", "Minimal"] as const;
type Mode = typeof modes[number];
export const profiles = {
  High:        { dpr: 1.5, terrain: 30, grains: 1, bats: 1, cables: 45 },
  Balanced:    { dpr: 1.25, terrain: 20, grains: .78, bats: .8, cables: 30 },
  Performance: { dpr: 1, terrain: 12, grains: .52, bats: .58, cables: 15 },
  Minimal:     { dpr: .85, terrain: 0, grains: .36, bats: .35, cables: 0 },
};
type Level = keyof typeof profiles;
const levels: Level[] = ["High", "Balanced", "Performance", "Minimal"];
const key = "portfolio:graphics";
const listeners = new Set<() => void>();
let mode: Mode = "Auto";
let level: Level = "Balanced";
let autoIndex = 1;
let reset = () => {};

export const graphics = () => profiles[level];
export const preference = () => mode;
export function subscribeGraphics(callback: () => void) {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
}
export const useGraphics = () => useSyncExternalStore(subscribeGraphics, graphics, () => profiles.Balanced);

function publish() {
  level = mode === "Auto" ? levels[autoIndex] : mode;
  document.documentElement.dataset.quality = level;
  listeners.forEach(listener => listener());
}

export function selectGraphics(value: string) {
  const next = modes.find(item => item === value);
  if (!next) return;
  mode = next;
  try { localStorage.setItem(key, mode); } catch { /* Storage may be disabled. */ }
  reset();
  publish();
}

// One rolling two-second sample for the whole page. Ignore isolated stalls,
// require sustained headroom to promote, and never grade a background tab.
export function startGraphics() {
  try { mode = modes.find(item => item === localStorage.getItem(key)) ?? "Auto"; } catch {}
  let frame = 0, last = 0, elapsed = 0, count = 0;
  let previous = 0, healthy = 0, cooldown = 0;
  function sample(now: number) {
    frame = requestAnimationFrame(sample);
    if (!last) { last = now; return; }
    elapsed += Math.min(100, now - last);
    last = now;
    count++;
    if (elapsed < 1000) return;
    const average = elapsed / count;
    count = elapsed = 0;
    const limit = [21, 28, 52, Infinity][autoIndex];
    healthy = average < 18.5 ? healthy + 1 : 0;
    if (now >= cooldown && previous > limit && average > limit) {
      autoIndex++;
      cooldown = now + 8000;
      healthy = 0;
      publish();
    } else if (now >= cooldown && healthy >= 20 && autoIndex > 0) {
      autoIndex--;
      healthy = 0;
      cooldown = now + 5000;
      publish();
    }
    previous = average;
  }
  reset = () => {
    cancelAnimationFrame(frame);
    count = elapsed = previous = healthy = last = 0;
    if (!document.hidden && mode === "Auto") frame = requestAnimationFrame(sample);
  };
  document.addEventListener("visibilitychange", reset);
  reset();
  publish();
  return () => {
    document.removeEventListener("visibilitychange", reset);
    cancelAnimationFrame(frame);
    reset = () => {};
  };
}

export function observeScene(element: Element, update: (visible: boolean) => void) {
  let inside = false;
  const sync = () => update(inside && !document.hidden);
  const observer = new IntersectionObserver(([entry]) => {
    inside = entry.isIntersecting && entry.intersectionRatio > 0;
    sync();
  }, { threshold: [0, .001] });
  observer.observe(element);
  document.addEventListener("visibilitychange", sync);
  return () => {
    observer.disconnect();
    document.removeEventListener("visibilitychange", sync);
  };
}
