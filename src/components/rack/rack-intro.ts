"use client";

import { createContext } from "react";

// Imperative animation clock shared by the gate and the existing live scene.
// Updates use methods; the React context value itself stays stable.
export type RackIntroShot = { push: number; pullback: number };
export const RACK_INTRO_TIMING = { doors: .62, pushAt: .46, push: .60, pullAt: 1.02, pullback: .72 } as const;
export const easeRackIntro = (t: number) => {
  const p = Math.max(0, Math.min(1, t));
  // Zero speed and acceleration at each end, including the reversal.
  return p * p * p * (p * (p * 6 - 15) + 10);
};
export type RackIntroDriver = { paint: (shot: RackIntroShot) => void; reset: () => void };
export class RackIntroBridge {
  private state: { active: boolean; driver: RackIntroDriver | null; onReady: (() => void) | null } = { active: false, driver: null, onReady: null };
  private warmupHeld = false;
  private readonly warmup = new Set<() => void>();
  get active() { return this.state.active; }
  get driver() { return this.state.driver; }
  get onReady() { return this.state.onReady; }
  setActive(active: boolean) { this.state.active = active; }
  setDriver(driver: RackIntroDriver | null) { this.state.driver = driver; }
  setOnReady(onReady: (() => void) | null) { this.state.onReady = onReady; }
  holdWarmup() { this.warmupHeld = true; }
  releaseWarmup() {
    this.warmupHeld = false;
    for (const start of this.warmup) start();
    this.warmup.clear();
  }
  whenWarmupAllowed(start: () => void) {
    if (this.warmupHeld) this.warmup.add(start);
    else start();
    return () => { this.warmup.delete(start); };
  }
}

export const RackIntroContext = createContext<RackIntroBridge | null>(null);
