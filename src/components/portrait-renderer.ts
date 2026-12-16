import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, OrthographicCamera, Points,
  Scene, ShaderMaterial, WebGLRenderer,
} from "three";
import { portraitHeight, portraitWidth, type PortraitParticles } from "./portrait-composition";

export type PortraitRenderer = {
  kind: "webgl" | "canvas";
  resize(width: number, height: number, dpr: number): void;
  draw(count: number, darkPaper: boolean): void;
  dispose(): void;
};

const vertexShader = /* glsl */ `
  attribute vec3 grain;
  uniform float pointScale;
  uniform float spread;
  varying vec4 particle;

  void main() {
    float diameter = grain.x * pointScale * spread;
    gl_PointSize = ceil(diameter + 1.2);
    particle = vec4(grain.yz, diameter, gl_PointSize);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float darkPaper;
  varying vec4 particle;

  void main() {
    float seed = particle.y;
    vec2 p = (gl_PointCoord - 0.5) * particle.w;
    float angle = seed * 6.283185;
    vec2 grain = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p;
    grain.y *= mix(1.1, 1.5, seed);
    float edge = length(grain) - particle.z * .5 + sin(grain.x * 5.0 + seed * 19.0) * .09;
    float opacity = (1.0 - smoothstep(-.42, .5, edge)) * mix(.76, 1.0, seed);
    if (opacity < .015) discard;
    float gray = mix(particle.x, .38 + particle.x * .62, darkPaper);
    gl_FragColor = vec4(vec3(gray), opacity);
  }
`;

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
  geometry.setAttribute("grain", new BufferAttribute(particles.grain, 3));
  const uniforms = { pointScale: { value: 1 }, spread: { value: 1 }, darkPaper: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  return {
    kind: "webgl",
    resize(width, height, dpr) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      uniforms.pointScale.value = width / portraitWidth * dpr;
    },
    draw(count, darkPaper) {
      geometry.setDrawRange(0, count);
      position.clearUpdateRanges();
      position.addUpdateRange(0, count * 3);
      position.needsUpdate = true;
      uniforms.spread.value = Math.min(1.3, Math.pow(particles.count / count, .27));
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

  return {
    kind: "canvas",
    resize(width, height, dpr) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      frame = ctx.createImageData(canvas.width, canvas.height);
    },
    draw(count, darkPaper) {
      if (!frame) return;
      const { data, width, height } = frame;
      const { position, grain } = particles;
      const scaleX = width / portraitWidth;
      const scaleY = height / portraitHeight;
      const scale = Math.min(1.4, Math.pow(particles.count / count, .27)) * scaleX * .5;
      data.fill(0);

      // Rasterize the few subpixels each grain covers into one reusable buffer.
      for (let i = 0; i < count * 3; i += 3) {
        const x = position[i] * scaleX - .5;
        const y = position[i + 1] * scaleY - .5;
        const extent = grain[i] * scale + .5;
        const tone = grain[i + 1];
        const opacity = .76 + .24 * grain[i + 2];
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
            const coverage = Math.min(1, edge) * opacity;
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
