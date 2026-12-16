export const portraitWidth = 640;
export const portraitHeight = 650;
export const assemblyDuration = 2.55;

const photoPlacement = { x: 70, y: 13, width: 500 };

export type PortraitParticles = {
  count: number;
  position: Float32Array;
  target: Float32Array;
  scatter: Float32Array;
  velocity: Float32Array;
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
  const position = new Float32Array(budget * 3);
  const target = new Float32Array(budget * 2);
  const scatter = new Float32Array(budget * 2);
  const velocity = new Float32Array(budget * 2);
  const grain = new Float32Array(budget * 3);
  const travel = new Float32Array(budget * 4);
  const random = seededRandom();

  let count = 0;
  for (let attempt = 1; count < budget && attempt <= budget * 16; attempt++) {
    // The low-discrepancy sequence covers the whole cutout even when the draw budget shrinks.
    const px = x + ((attempt * .754877666) % 1) * width;
    const py = y + ((attempt * .569840291) % 1) * (portraitHeight - y);
    const sample = Math.floor(py) * portraitWidth + Math.floor(px);
    const alpha = pixels[sample * 4 + 3] / 255;
    if (alpha < .04) continue;

    const gray = luminance[sample];
    const dark = 1 - gray;
    // Thin the grains below the folded arms so the cutout has no hard lower edge.
    const hem = 642 - Math.sin(px * .026) * 6;
    const taper = Math.max(0, Math.min(1, (hem - py) / 78));
    if (random() > alpha * taper * taper * (3 - 2 * taper) * (.56 + dark * .44)) continue;

    const pair = count * 2;
    const item = count * 3;
    const route = count * 4;
    target[pair] = px + (random() - .5) * 1.3;
    target[pair + 1] = py + (random() - .5) * 1.3;

    // Start from an independent sand cloud, with no spatial relationship to the photograph.
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    position[item] = scatter[pair] = 320 + Math.cos(angle) * radius * 307;
    position[item + 1] = scatter[pair + 1] = 325 + Math.sin(angle) * radius * 312;
    const seed = random();
    const surrounding = (luminance[sample - 2] + luminance[sample + 2] +
      luminance[sample - portraitWidth * 2] + luminance[sample + portraitWidth * 2]) * .25;
    const detail = (gray - surrounding) * .75 * alpha;
    grain[item] = .92 + dark * .64 + seed * seed * .54;
    grain[item + 1] = Math.max(.015, Math.min(.98, gray * 1.19 - .105 + detail + (random() - .5) * .16));
    grain[item + 2] = seed;

    travel[route] = random() * .64;
    travel[route + 1] = 1.18 + random() * .72;
    travel[route + 2] = (random() - .5) * 215;
    travel[route + 3] = (random() - .5) * 185;
    count++;
  }
  return count ? { count, position, target, scatter, velocity, grain, travel } : null;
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
  const radius = 64;
  const damping = Math.exp(-10 * dt);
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

    const seed = grain[item + 2];
    const spring = 65 + seed * 34;
    let ax = dx * spring;
    let ay = dy * spring;
    if (disturbed) {
      const distance = Math.max(2, Math.sqrt(distanceSquared));
      const falloff = 1 - distance / radius;
      const force = falloff * falloff * (3700 + seed * 2300) * pointer.strength / distance;
      const drift = (seed - .5) * .64;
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
