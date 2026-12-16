import { gsap } from "gsap";

const full = "inset(-5% -5% -5% -5%) fill-box";
const lintel = "inset(-5% -5% 97% -5%) fill-box";
const centerOfLintel = "inset(-5% 50% 97% 50%) fill-box";

export function prepareGateDrawing(scene: HTMLElement, callbacks: {
  begin: () => void;
  drop: (progress: number) => void;
  done: () => void;
}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const progress = scene.querySelector("progress");
  let timeline: gsap.core.Timeline | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let finished = false;

  function complete() {
    if (disposed || finished) return;
    finished = true;
    clearTimeout(deadline);
    scene.setAttribute("data-drawing-done", "");
    callbacks.done();
  }

  function reduceMotion() {
    if (!reduced.matches || finished) return;
    timeline?.progress(1).kill();
    complete();
  }

  function draw() {
    if (disposed || finished || timeline) return;
    clearTimeout(deadline);
    if (progress) progress.value = progress.max;
    if (reduced.matches) { complete(); return; }
    const ink = (name: string, scope = scene) => scope.querySelectorAll(`[data-gate-ink="${name}"]`);
    const left = scene.querySelector<HTMLElement>(".ssh-panel-left")!;
    const right = scene.querySelector<HTMLElement>(".ssh-panel-right")!;
    const guide = scene.querySelector(".ssh-drawing-guides");
    const drop = { progress: 0 };
    timeline = gsap.timeline({ paused: true, onComplete: complete });
    const tl = timeline;
    const reveal = (targets: gsap.TweenTarget, clipPath: string, at: number, duration: number) => {
      tl.fromTo(targets, { clipPath, visibility: "visible" }, {
        clipPath: full, duration, ease: "power1.inOut", clearProps: "clipPath", immediateRender: false,
      }, at);
    };
    const frame = (name: string, at: number, lintelDuration: number, jambDuration: number) => {
      const strokes = ink(name);
      tl.fromTo(strokes, { clipPath: centerOfLintel, visibility: "visible" }, {
        clipPath: lintel, duration: lintelDuration, ease: "power1.inOut", immediateRender: false,
      }, at).to(strokes, { clipPath: full, duration: jambDuration, ease: "power1.inOut", clearProps: "clipPath" }, at + lintelDuration);
    };

    tl.call(callbacks.begin, [], 0)
      .fromTo(guide, { opacity: 0, scale: .22 }, { opacity: 1, scale: 1, duration: .26, ease: "power2.out" }, 0)
      .to(scene.querySelector(".ssh-connection"), { opacity: 0, duration: .24, ease: "power1.inOut" }, .10);
    frame("outer-frame", .14, .15, .20);
    frame("inner-frame", .39, .13, .20);
    reveal(ink("leaf", left), "inset(-5% -5% -5% 100%) fill-box", .57, .23);
    reveal(ink("leaf", right), "inset(-5% 100% -5% -5%) fill-box", .57, .23);
    reveal(ink("detail", left), "inset(-5% -5% -5% 100%) fill-box", .73, .23);
    reveal(ink("detail", right), "inset(-5% 100% -5% -5%) fill-box", .73, .23);
    reveal(ink("detail", scene.querySelector<HTMLElement>(".ssh-frame")!), "inset(-5% 50% -5% 50%) fill-box", .73, .24);
    reveal(ink("lock"), "inset(48% 42% 48% 42%)", .90, .17);
    reveal(ink("floor"), "inset(-5% -5% 100% -5%) fill-box", 1.01, .21);
    tl.fromTo(ink("environment"), { opacity: 0, visibility: "visible" }, { opacity: 1, duration: .23, immediateRender: false }, 1.13)
      .fromTo(ink("title"), { opacity: 0, visibility: "visible" }, { opacity: 1, duration: .22, immediateRender: false }, 1.17)
      .to(guide, { opacity: 0, duration: .28 }, 1.07)
      .call(() => callbacks.drop(0), [], 1.09)
      .to(drop, { progress: 1, duration: .57, ease: "none", onUpdate: () => callbacks.drop(drop.progress) }, 1.09);
    tl.play();
  }

  reduced.addEventListener("change", reduceMotion);
  if (progress) progress.value = 1; // The inline scene and interactive key have mounted.
  if (reduced.matches) complete();
  else {
    // The rack can warm behind the gate. Only the intro's own type needs a short readiness window.
    deadline = setTimeout(draw, 380);
    if (document.fonts) {
      const font = `400 10px ${getComputedStyle(scene).fontFamily}`;
      void Promise.resolve().then(() => document.fonts.load(font, "ESTABLISHING CONNECTION")).then(draw, draw);
    } else draw();
  }

  return () => {
    disposed = true;
    clearTimeout(deadline);
    timeline?.kill();
    reduced.removeEventListener("change", reduceMotion);
  };
}
