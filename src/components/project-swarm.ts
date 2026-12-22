import { graphics } from "./graphics";
const cell = 64;
const cycle = .4;

type Bat = {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  drift: number;
  age: number;
};

export function createProjectSwarm(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  const mask = document.createElement("canvas");
  const ink = mask.getContext("2d");
  if (!context || !ink) return null;
  const sheet = new Image();
  sheet.src = "/bat-sprites-white.png";
  let ready = false;
  sheet.decode().then(() => { ready = true; }, () => { /* Keep the reveal usable. */ });

  let progress = -1;
  let density = 0;
  let pixel = 4;
  let edge = new Int32Array(0);
  const bats: Bat[] = [];
  const pool: Bat[] = [];

  // This mask is a pure function of scroll and viewport size. Reversing
  // through a scroll position reproduces exactly the same silhouette.
  function reveal(position: number) {
    if (!ink || position === progress) return;
    const { width, height } = mask;
    // Build up the flock against black before advancing the edge.
    const buildup = Math.min(1, Math.max(0, (position - .12) / .28));
    const fade = Math.min(1, (1 - position) / .15);
    density = Math.round(Math.min(64, width / 22) * (.18 + .82 * buildup) * fade);
    const previous = progress;
    progress = position;
    if (previous >= 0 && previous <= .4 && position <= .4) return;
    const value = Math.max(0, (position - .4) / .6);
    const coverage = value * value * (3 - 2 * value);
    const amplitude = Math.min(80, height * .1) * Math.sin(Math.PI * coverage);
    ink.clearRect(0, 0, width, height);
    ink.fillStyle = "#fff";
    for (let i = 0; i < edge.length; i++) {
      const x = i * pixel;
      const ripple = .52 * Math.sin(x / 71) + .28 * Math.sin(x / 23) +
        .18 * Math.sin(x / 8) + .14 * Math.sin(i * 173.1);
      const y = height * (1 - coverage) + amplitude * ripple;
      edge[i] = value === 0 ? height : Math.min(height, Math.round(y / pixel) * pixel);
      ink.fillRect(x, edge[i], pixel, height - edge[i]);
    }
  }

  function resize() {
    if (!context || !ink) return;
    const ratio = Math.min(1, 1600 / Math.max(canvas.clientWidth, canvas.clientHeight));
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    for (const bat of bats) {
      bat.x *= width / canvas.width;
      bat.y *= height / canvas.height;
    }
    canvas.width = mask.width = width;
    canvas.height = mask.height = height;
    context.imageSmoothingEnabled = false;
    pixel = width < 700 ? 3 : 5;
    edge = new Int32Array(Math.ceil(width / pixel));
    progress = -1;
  }

  function advance(seconds: number) {
    if (!context || progress < 0) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    if (ready) {
      // Only newly spawned bats sample the boundary. Existing flights
      // continue on their own trajectories, even when scrolling reverses.
      const target = Math.ceil(density * graphics().bats);
      while (bats.length < target) {
        const x = Math.random() * width;
        const size = Math.round(cell * (width < 700 ? .55 : .7) * (1 + Math.random() * .6));
        // Let the first few wings clear the edge promptly on a fast entry.
        const buildupDelay = bats.length < 5 ? .08 : 1;
        const bat = pool.pop() ?? { x, size, y: 0, age: 0, phase: 0, speed: 0, drift: 0 };
        bat.x = x;
        bat.size = size;
        bat.y = edge[Math.floor(x / pixel)] + Math.random() * Math.min(height * .25, 150) * buildupDelay;
        bat.age = 0;
        bat.phase = Math.random();
        bat.speed = (height * .25 + 95) * (.8 + Math.random() * .75);
        bat.drift = 12 + Math.random() * 32;
        bats.push(bat);
      }
      for (let i = bats.length - 1; i >= 0; i--) {
        const bat = bats[i];
        bat.age += seconds;
        bat.y -= bat.speed * seconds;
        if (bat.y + bat.size < 0) {
          pool.push(bat);
          const tail = bats.pop()!;
          if (i < bats.length) bats[i] = tail;
          continue;
        }
        if (bat.y > height) continue;
        const x = bat.x + bat.drift * Math.sin(bat.age * 2 + bat.phase * Math.PI * 2);
        // CSS steps(1) at 14.3% intervals. The 100% pose loops to frame zero.
        const frame = Math.floor(((bat.age / cycle + bat.phase) % 1) / .143);
        context.drawImage(sheet, frame * cell, 0, cell, cell,
          Math.round(x - bat.size / 2), Math.round(bat.y), bat.size, bat.size);
      }
    }
    context.drawImage(mask, 0, 0);
  }

  function reset() {
    pool.push(...bats);
    bats.length = 0;
    progress = -1;
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }
  return { advance, resize, reveal, reset };
}
