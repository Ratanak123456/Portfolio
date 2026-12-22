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

export type PortraitPointer = {
  x: number;
  y: number;
  startX: number;
  startY: number;
  velocityX: number;
  velocityY: number;
  strength: number;
};

export type PortraitViewport = { width: number; height: number; paddingX: number; paddingY: number; dpr: number };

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

export function settleParticles(particles: PortraitParticles, count: number, start = 0) {
  const { position, target, velocity } = particles;
  for (let i = start; i < count; i++) {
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

export function moveParticles(
  particles: PortraitParticles, pointer: PortraitPointer, viewport: PortraitViewport, dt: number, time: number, count: number,
) {
  const { position, target, velocity, grain } = particles;
  const scale = viewport.width / portraitWidth;
  const scaleY = viewport.height / portraitHeight;
  const pointerSpeed = Math.hypot(pointer.velocityX, pointer.velocityY) * scale;
  const speed = clampUnit(pointerSpeed / 1500);
  const radius = Math.min(85 + speed * 43, viewport.width * .29) / scale;
  const radiusSquared = radius * radius;
  const pathX = pointer.x - pointer.startX;
  const pathY = pointer.y - pointer.startY;
  const pathLength = Math.hypot(pathX, pathY);
  const pathFraction = Math.min(1, radius * 1.5 / Math.max(1, pathLength));
  const sweepX = pathX * pathFraction;
  const sweepY = pathY * pathFraction;
  const sweepStartX = pointer.x - sweepX;
  const sweepStartY = pointer.y - sweepY;
  const inverseSweepLength = 1 / Math.max(.001, sweepX * sweepX + sweepY * sweepY);
  const sweepLeft = Math.min(sweepStartX, pointer.x) - radius;
  const sweepRight = Math.max(sweepStartX, pointer.x) + radius;
  const sweepTop = Math.min(sweepStartY, pointer.y) - radius;
  const sweepBottom = Math.max(sweepStartY, pointer.y) + radius;
  const radial = pointer.strength * (1400 + speed ** 1.35 * 16400) / scale;
  const wind = pointer.strength * (1.15 + speed * 2.7) * Math.min(1, 1800 / Math.max(1, pointerSpeed));
  const left = -viewport.paddingX / scale;
  const right = portraitWidth - left;
  const top = -viewport.paddingY / scaleY;
  const bottom = portraitHeight - top;
  const edgeWidth = 64 / scale;
  const throwLimit = Math.min(180, viewport.width * .33);
  const springFrequency = 7.4;
  const spring = springFrequency * springFrequency;
  const damping = Math.exp(-springFrequency * dt);
  const snapDistance = .045 / scale;
  const snapSpeed = .35 / scale;
  let moving = false;

  for (let i = 0; i < count; i++) {
    const item = i * 3;
    const pair = i * 2;
    const x = position[item];
    const y = position[item + 1];
    const vx = velocity[pair];
    const vy = velocity[pair + 1];
    const originX = target[pair];
    const originY = target[pair + 1];
    const dx = x - originX;
    const dy = y - originY;
    let forceX = 0;
    let forceY = 0;
    if (pointer.strength > 0 && x > sweepLeft && x < sweepRight && y > sweepTop && y < sweepBottom) {
      // Sweep the brush between frames so a fast pointer can still catch the grains along its path.
      const fraction = clampUnit(((x - sweepStartX) * sweepX + (y - sweepStartY) * sweepY) * inverseSweepLength);
      const px = x - sweepStartX - fraction * sweepX;
      const py = y - sweepStartY - fraction * sweepY;
      const distanceSquared = px * px + py * py;
      if (distanceSquared < radiusSquared) {
        const seed = grain[i * 4 + 2];
        const distance = Math.max(2, Math.sqrt(distanceSquared));
        const falloff = 1 - distance / radius;
        const drive = radial * falloff * falloff * (.64 + seed * .78) / distance;
        const drift = (seed - .5) * 1.22 + Math.sin(time * 9 + seed * 29) * .22;
        const carry = wind * falloff * (.42 + seed * .76);
        forceX = (px - py * drift + 1.5 * drift) * drive + pointer.velocityX * carry;
        forceY = (py + px * drift - 1.5 * drift) * drive + pointer.velocityY * carry;

        // Taper outward gusts near the padded edges, accounting for existing momentum.
        const aheadX = x + vx * .09;
        const aheadY = y + vy * .09;
        forceX *= clampUnit((forceX < 0 ? aheadX - left : right - aheadX) / edgeWidth);
        forceY *= clampUnit((forceY < 0 ? aheadY - top : bottom - aheadY) / edgeWidth);
        const travelX = aheadX - originX;
        const travelY = aheadY - originY;
        if (forceX * travelX + forceY * travelY > 0) {
          const room = throwLimit - Math.hypot(travelX, travelY) * scale;
          const remainingForce = smoothUnit(room / 60);
          forceX *= remainingForce;
          forceY *= remainingForce;
        }
      }
    }

    if (forceX === 0 && forceY === 0 && Math.abs(dx) + Math.abs(dy) < snapDistance && Math.abs(vx) + Math.abs(vy) < snapSpeed) {
      if (dx !== 0 || dy !== 0 || vx !== 0 || vy !== 0) {
        position[item] = originX;
        position[item + 1] = originY;
        velocity[pair] = velocity[pair + 1] = 0;
      }
      continue;
    }

    // Integrate a critically damped spring over the frame under the current wind force.
    const offsetX = forceX / spring;
    const offsetY = forceY / spring;
    const displacedX = dx - offsetX;
    const displacedY = dy - offsetY;
    const momentumX = vx + springFrequency * displacedX;
    const momentumY = vy + springFrequency * displacedY;
    position[item] = originX + offsetX + (displacedX + momentumX * dt) * damping;
    position[item + 1] = originY + offsetY + (displacedY + momentumY * dt) * damping;
    velocity[pair] = (vx - springFrequency * momentumX * dt) * damping;
    velocity[pair + 1] = (vy - springFrequency * momentumY * dt) * damping;
    moving = true;
  }

  return moving;
}
