import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, OrthographicCamera, Points,
  Scene, ShaderMaterial, WebGLRenderer,
} from "three";
import { portraitHeight, portraitWidth, type PortraitParticles, type PortraitViewport } from "./portrait-composition";

export type PortraitRenderer = {
  kind: "webgl" | "canvas";
  resize(viewport: PortraitViewport): void;
  draw(count: number, darkPaper: boolean): void;
  dispose(): void;
};

const vertexShader = /* glsl */ `
  attribute vec4 grain;
  uniform float pointScale;
  uniform float spread;
  varying vec4 particle;

  void main() {
    float diameter = grain.x * pointScale * spread;
    gl_PointSize = ceil(diameter + 1.0);
    particle = vec4(grain.yz, diameter, grain.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float darkPaper;
  varying vec4 particle;

  void main() {
    float seed = particle.y;
    vec2 p = (gl_PointCoord - 0.5) * ceil(particle.z + 1.0);
    float angle = seed * 6.283185;
    vec2 grain = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p;
    grain.y *= mix(1.02, 1.24, seed);
    float edge = length(grain) - particle.z * .5 + sin(grain.x * 5.0 + seed * 19.0) * .065;
    float opacity = (1.0 - smoothstep(-.30, .45, edge)) * particle.w;
    if (opacity < .015) discard;
    float gray = mix(particle.x, .38 + particle.x * .62, darkPaper);
    gl_FragColor = vec4(vec3(gray), opacity);
  }
`;

function grainScale(available: number, count: number) {
  return Math.min(1.19, Math.pow(available / count, .22));
}

export function createWebGLPortrait(canvas: HTMLCanvasElement, particles: PortraitParticles): PortraitRenderer | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
  if (!context) return null;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(0, portraitWidth, 0, portraitHeight, .1, 10);
  camera.position.z = 1;
  renderer.setClearColor(0, 0);

  const geometry = new BufferGeometry();
  const position = new BufferAttribute(particles.position, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("grain", new BufferAttribute(particles.grain, 4));
  const uniforms = { pointScale: { value: 1 }, spread: { value: 1 }, darkPaper: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  return {
    kind: "webgl",
    resize({ width, height, paddingX, paddingY, dpr }) {
      camera.left = -paddingX * portraitWidth / width;
      camera.right = portraitWidth - camera.left;
      camera.top = -paddingY * portraitHeight / height;
      camera.bottom = portraitHeight - camera.top;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(width + 2 * paddingX, height + 2 * paddingY, false);
      uniforms.pointScale.value = width / portraitWidth * dpr;
    },
    draw(count, darkPaper) {
      geometry.setDrawRange(0, count);
      position.clearUpdateRanges();
      position.addUpdateRange(0, count * 3);
      position.needsUpdate = true;
      uniforms.spread.value = grainScale(particles.count, count);
      uniforms.darkPaper.value = darkPaper ? 1 : 0;
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}

export function createCanvasPortrait(canvas: HTMLCanvasElement, particles: PortraitParticles): PortraitRenderer | null {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return null;

  let frame: ImageData | null = null;
  let insetX = 0;
  let insetY = 0;

  return {
    kind: "canvas",
    resize({ width, height, paddingX, paddingY, dpr }) {
      insetX = Math.round(paddingX * dpr);
      insetY = Math.round(paddingY * dpr);
      canvas.width = Math.round(width * dpr) + 2 * insetX;
      canvas.height = Math.round(height * dpr) + 2 * insetY;
      frame = ctx.createImageData(canvas.width, canvas.height);
    },
    draw(count, darkPaper) {
      if (!frame) return;
      const { data, width, height } = frame;
      const { position, grain } = particles;
      const scaleX = (width - 2 * insetX) / portraitWidth;
      const scaleY = (height - 2 * insetY) / portraitHeight;
      const scale = grainScale(particles.count, count) * scaleX * .5;
      data.fill(0);

      // Rasterize the few subpixels each grain covers into one reusable buffer.
      for (let i = 0; i < count; i++) {
        const x = insetX + position[i * 3] * scaleX - .5;
        const y = insetY + position[i * 3 + 1] * scaleY - .5;
        const extent = grain[i * 4] * scale + .45;
        const tone = grain[i * 4 + 1];
        const opacity = grain[i * 4 + 3];
        const gray = (darkPaper ? .38 + tone * .62 : tone) * 255;
        const left = Math.max(0, Math.ceil(x - extent));
        const right = Math.min(width - 1, Math.floor(x + extent));
        const top = Math.max(0, Math.ceil(y - extent));
        const bottom = Math.min(height - 1, Math.floor(y + extent));

        for (let row = top; row <= bottom; row++) {
          const dy = row - y;
          for (let col = left; col <= right; col++) {
            const dx = col - x;
            const edge = extent - Math.sqrt(dx * dx + dy * dy);
            if (edge <= .01) continue;
            const smooth = Math.min(1, edge / .75);
            const coverage = smooth * smooth * (3 - 2 * smooth) * opacity;
            const pixel = (row * width + col) * 4;
            const below = data[pixel + 3] * (1 - coverage);
            const above = coverage * 255;
            const alpha = above + below;
            const shade = (gray * above + data[pixel] * below) / alpha;
            data[pixel] = data[pixel + 1] = data[pixel + 2] = shade;
            data[pixel + 3] = alpha;
          }
        }
      }
      ctx.putImageData(frame, 0, 0);
    },
    dispose() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
