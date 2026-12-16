export const portraitWidth = 640;
export const portraitHeight = 650;
export const assemblyDuration = 2.55;

const photoPlacement = { x: 70, y: 13, width: 500 };
const grainSpacing = 1.02;

export type PortraitParticles = {
  count: number;
  position: Float32Array;
  target: Float32Array;
  scatter: Float32Array;
  velocity: Float32Array;
  // Interleaved diameter, grayscale, seed, and opacity for each grain.
  grain: Float32Array;
  travel: Float32Array;
};

export type PortraitPointer = { x: number; y: number; strength: number };

function seededRandom() {
  let seed = 53721;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function clampUnit(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothUnit(value: number) {
  const t = clampUnit(value);
  return t * t * (3 - 2 * t);
}

function focusAt(x: number, y: number, centerX: number, centerY: number, radiusX: number, radiusY: number) {
  const dx = (x - centerX) / radiusX;
  const dy = (y - centerY) / radiusY;
  return 1 - smoothUnit((dx * dx + dy * dy - .42) / .66);
}

function nearbyTone(luminance: Float32Array, pixels: Uint8ClampedArray, index: number, center: number) {
  // Ignore transparent neighbors when sharpening the cutout boundary.
  return pixels[index * 4 + 3] >= 128 ? luminance[index] : center;
}

export function generatePortraitParticles(image: HTMLImageElement, budget: number): PortraitParticles | null {
  const source = document.createElement("canvas");
  source.width = portraitWidth;
  source.height = portraitHeight;
  const context = source.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const { x, y, width } = photoPlacement;
  const height = width * image.naturalHeight / image.naturalWidth;
  context.drawImage(image, x, y, width, height);
  const pixels = context.getImageData(0, 0, portraitWidth, portraitHeight).data;
  const luminance = new Float32Array(pixels.length / 4);
  for (let i = 0; i < luminance.length; i++) {
    const pixel = i * 4;
    luminance[i] = (pixels[pixel] * .2126 + pixels[pixel + 1] * .7152 + pixels[pixel + 2] * .0722) / 255;
  }
  const random = seededRandom();
  const columns = Math.floor(width / grainSpacing);
  const rows = Math.floor((portraitHeight - y) / grainSpacing);
  const candidates = new Float32Array(columns * rows * 5);
  const ranked = new Uint32Array(columns * rows);
  let available = 0;

  // One lightly jittered site per staggered cell keeps adjacent grains from piling up.
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? .25 : .75;
    for (let column = 0; column < columns; column++) {
      const px = x + (column + offset) * grainSpacing + (random() - .5) * .34;
      const py = y + (row + .5) * grainSpacing + (random() - .5) * .34;
      const sample = Math.floor(py) * portraitWidth + Math.floor(px);
      const alpha = pixels[sample * 4 + 3] / 255;
      if (alpha < .06) continue;

      const hem = 642 - Math.sin(px * .026) * 6;
      const taper = smoothUnit((hem - py) / 78);
      if (taper === 0) continue;

      const gray = luminance[sample];
      const left = nearbyTone(luminance, pixels, sample - 1, gray);
      const right = nearbyTone(luminance, pixels, sample + 1, gray);
      const above = nearbyTone(luminance, pixels, sample - portraitWidth, gray);
      const below = nearbyTone(luminance, pixels, sample + portraitWidth, gray);
      const fine = gray - (left + right + above + below) * .25;
      const local = gray - (nearbyTone(luminance, pixels, sample - 4, gray) +
        nearbyTone(luminance, pixels, sample + 4, gray) +
        nearbyTone(luminance, pixels, sample - portraitWidth * 4, gray) +
        nearbyTone(luminance, pixels, sample + portraitWidth * 4, gray)) * .25;
      const gradient = Math.hypot(right - left, below - above);
      const outline = alpha - Math.min(pixels[(sample - 1) * 4 + 3], pixels[(sample + 1) * 4 + 3],
        pixels[(sample - portraitWidth) * 4 + 3], pixels[(sample + portraitWidth) * 4 + 3]) / 255;
      const detail = clampUnit(gradient * 3.5 + Math.abs(local) * 2.6 + outline * .84);

      // These regions follow the source framing. Image gradients pick out the actual features within them.
      const head = focusAt(px, py, 349, 143, 117, 151);
      const features = focusAt(px, py, 350, 161, 88, 64);
      const collar = focusAt(px, py, 344, 321, 103, 76);
      const enhanced = clampUnit((gray - .045 + fine * .95 + local * .66) / .925);
      const tone = enhanced ** 1.28;
      const weight = alpha * taper * (.46 + (1 - tone) * .8 + head * 2.65 + features * 2.4 +
        collar * .74 + detail * (1.85 + head + features));

      const item = available * 5;
      candidates[item] = px;
      candidates[item + 1] = py;
      candidates[item + 2] = tone;
      candidates[item + 3] = detail;
      candidates[item + 4] = Math.log(1 - random()) / weight;
      ranked[available] = available;
      available++;
    }
  }

  if (!available) return null;
  // Weighted sampling without replacement keeps facial detail in the drawing budget on slower devices.
  const order = ranked.subarray(0, available).sort((a, b) => candidates[b * 5 + 4] - candidates[a * 5 + 4]);
  const count = Math.min(budget, available);
  const position = new Float32Array(count * 3);
  const target = new Float32Array(count * 2);
  const scatter = new Float32Array(count * 2);
  const velocity = new Float32Array(count * 2);
  const grain = new Float32Array(count * 4);
  const travel = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const candidate = order[i] * 5;
    const pair = i * 2;
    const item = i * 3;
    const appearance = i * 4;
    const tone = candidates[candidate + 2];
    const detail = candidates[candidate + 3];
    target[pair] = candidates[candidate];
    target[pair + 1] = candidates[candidate + 1];

    // Start from an independent sand cloud, with no spatial relationship to the photograph.
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    position[item] = scatter[pair] = 320 + Math.cos(angle) * radius * 307;
    position[item + 1] = scatter[pair + 1] = 325 + Math.sin(angle) * radius * 312;
    const seed = random();
    grain[appearance] = 1.86 + (seed - .5) * .34 + (1 - tone) * .14 - detail * .24;
    grain[appearance + 1] = clampUnit(tone + (random() - .5) * (.051 - detail * .027));
    grain[appearance + 2] = seed;
    grain[appearance + 3] = .87 + seed * .07 + detail * (1 - tone) * .06;

    travel[appearance] = random() * .64;
    travel[appearance + 1] = 1.18 + random() * .72;
    travel[appearance + 2] = (random() - .5) * 215;
    travel[appearance + 3] = (random() - .5) * 185;
  }
  return { count, position, target, scatter, velocity, grain, travel };
}

export function settleParticles(particles: PortraitParticles, count: number) {
  const { position, target, velocity } = particles;
  for (let i = 0; i < count; i++) {
    position[i * 3] = target[i * 2];
    position[i * 3 + 1] = target[i * 2 + 1];
    velocity[i * 2] = velocity[i * 2 + 1] = 0;
  }
}

export function assembleParticles(particles: PortraitParticles, time: number, count: number) {
  const { position, target, scatter, travel } = particles;
  for (let i = 0; i < count; i++) {
    const pair = i * 2;
    const item = i * 3;
    const route = i * 4;
    const progress = Math.min(1, Math.max(0, (time - travel[route]) / travel[route + 1]));
    const approach = progress * progress * (3 - 2 * progress);
    const arc = 4 * approach * (1 - approach);
    position[item] = scatter[pair] + (target[pair] - scatter[pair]) * approach + travel[route + 2] * arc;
    position[item + 1] = scatter[pair + 1] + (target[pair + 1] - scatter[pair + 1]) * approach + travel[route + 3] * arc;
  }
}

export function moveParticles(particles: PortraitParticles, pointer: PortraitPointer, dt: number, count: number) {
  const { position, target, velocity, grain } = particles;
  const radius = 46;
  const damping = Math.exp(-21 * dt);
  let moving = false;

  for (let i = 0; i < count; i++) {
    const item = i * 3;
    const pair = i * 2;
    const x = position[item];
    const y = position[item + 1];
    const dx = target[pair] - x;
    const dy = target[pair + 1] - y;
    const vx = velocity[pair];
    const vy = velocity[pair + 1];
    const px = x - pointer.x;
    const py = y - pointer.y;
    const distanceSquared = px * px + py * py;
    const disturbed = pointer.strength > 0 && distanceSquared < radius * radius;

    if (!disturbed && Math.abs(dx) + Math.abs(dy) < .055 && Math.abs(vx) + Math.abs(vy) < .48) {
      position[item] = target[pair];
      position[item + 1] = target[pair + 1];
      velocity[pair] = velocity[pair + 1] = 0;
      continue;
    }

    const seed = grain[i * 4 + 2];
    const spring = 155 + seed * 36;
    let ax = dx * spring;
    let ay = dy * spring;
    if (disturbed) {
      const distance = Math.max(2, Math.sqrt(distanceSquared));
      const falloff = 1 - distance / radius;
      const force = falloff * falloff * (810 + seed * 470) * pointer.strength / distance;
      const drift = (seed - .5) * .48;
      ax += (px - py * drift + drift) * force;
      ay += (py + px * drift - drift) * force;
    }

    const nextX = (vx + ax * dt) * damping;
    const nextY = (vy + ay * dt) * damping;
    velocity[pair] = nextX;
    velocity[pair + 1] = nextY;
    position[item] = x + nextX * dt;
    position[item + 1] = y + nextY * dt;
    moving ||= !disturbed || Math.abs(nextX) + Math.abs(nextY) > .48;
  }

  return moving;
}
