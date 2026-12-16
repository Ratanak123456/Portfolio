import type { gsap } from "gsap";

function measureStrokes(scene: HTMLElement) {
  // Pencil strokes are non-scaling, so dash lengths must be measured in screen pixels.
  const strokes = scene.querySelectorAll<SVGPathElement>("[data-gate-stroke]");
  const lengths = Array.from(strokes, stroke => {
    const matrix = stroke.getScreenCTM();
    const length = stroke.getTotalLength();
    if (!matrix) return length;
    let previous = stroke.getPointAtLength(0).matrixTransform(matrix);
    let projected = 0;
    const samples = 40;
    for (let i = 1; i <= samples; i++) {
      const point = stroke.getPointAtLength(length * i / samples).matrixTransform(matrix);
      projected += Math.hypot(point.x - previous.x, point.y - previous.y);
      previous = point;
    }
    return projected * 1.018 + 1;
  });
  strokes.forEach((stroke, i) => stroke.style.setProperty("--stroke-length", `${lengths[i]}px`));
}

export function prepareGateDrawing(scene: HTMLElement, timeline: gsap.core.Timeline, callbacks: {
  begin: () => void;
  drop: (progress: number) => void;
  done: () => void;
}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const progress = scene.querySelector("progress");
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let finished = false;
  let fontReady = false;
  function onResize() { if (!finished) measureStrokes(scene); }

  function complete() {
    if (disposed || finished) return;
    finished = true;
    clearTimeout(deadline);
    window.removeEventListener("resize", onResize);
    scene.setAttribute("data-drawing-done", "");
    if (progress) progress.value = progress.max;
    callbacks.done();
  }

  function reduceMotion() {
    if (!reduced.matches || finished) return;
    timeline.clear().pause(0);
    complete();
  }

  function releaseDrawing() {
    if (disposed || finished || fontReady) return;
    fontReady = true;
    clearTimeout(deadline);
    if (progress) progress.value = progress.max;
    timeline.removePause("drawing");
    if (timeline.paused()) timeline.resume();
  }

  reduced.addEventListener("change", reduceMotion);
  if (reduced.matches) complete();
  else {
    measureStrokes(scene);
    window.addEventListener("resize", onResize);
    const fill = scene.querySelector(".ssh-progress-fill");
    const guide = scene.querySelector(".ssh-drawing-guides");
    const ink = (name: string) => scene.querySelectorAll(`[data-gate-ink="${name}"]`);
    const drop = { progress: 0 };
    const trace = (name: string, at: number, duration: number) => {
      timeline.to(ink(name), {
        "--gate-trace": 1, visibility: "visible", duration, ease: "power2.inOut", stagger: name === "floor" ? .04 : 0,
      }, at);
    };
    const reveal = (name: string, at: number, duration: number, ease = "power3.out") => {
      timeline.fromTo(ink(name), { opacity: 0, visibility: "visible" }, { opacity: 1, duration, ease, immediateRender: false }, at);
    };

    if (progress) progress.value = 1; // The inline drawings and the actual key have mounted.
    timeline.to(fill, { scaleX: .5, duration: .19, ease: "power2.out" }, 0)
      .to(scene.querySelector(".ssh-guide-orbit"), { strokeDashoffset: -7, duration: .47, ease: "power2.out" }, 0)
      .addLabel("drawing", .12)
      .addPause("drawing")
      .call(callbacks.begin, [], "drawing")
      .to(fill, { scaleX: 1, duration: .20, ease: "power2.out" }, "drawing")
      .fromTo(guide, { opacity: 0, scale: .25 }, { opacity: 1, scale: 1, duration: .36, ease: "power2.inOut" }, "drawing")
      .to(scene.querySelector(".ssh-connection"), { opacity: 0, duration: .28, ease: "power2.out" }, .26);
    trace("outer-frame", .19, .40);
    trace("inner-frame", .47, .39);
    trace("leaf", .75, .32);
    reveal("detail", .98, .30);
    reveal("lock", 1.16, .23);
    trace("floor", 1.29, .28);
    reveal("environment", 1.48, .24);
    reveal("title", 1.41, .23, "power2.out");
    timeline.to(guide, { opacity: 0, duration: .38, ease: "power2.out" }, .92)
      .to(drop, { progress: 1, duration: .63, ease: "none", onUpdate: () => callbacks.drop(drop.progress) }, 1.13);
    reveal("instruction", 1.62, .23, "power2.out");
    timeline.call(complete, [], 1.85).play(0);

    // The optional font gets a short readiness window while the inline blueprint is already visible.
    deadline = setTimeout(releaseDrawing, 380);
    if (document.fonts) {
      const font = `400 10px ${getComputedStyle(scene).fontFamily}`;
      void Promise.resolve().then(() => document.fonts.load(font, "ESTABLISHING CONNECTION")).then(releaseDrawing, releaseDrawing);
    } else releaseDrawing();
  }

  return () => {
    disposed = true;
    clearTimeout(deadline);
    reduced.removeEventListener("change", reduceMotion);
    window.removeEventListener("resize", onResize);
  };
}
