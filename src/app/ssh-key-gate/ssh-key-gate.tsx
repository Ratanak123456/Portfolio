"use client";

import { Component, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type PointerEvent as ReactPointerEvent } from "react";
import { gsap } from "gsap";
import "./ssh-key-gate.css";
import { ConnectionDrawing, DoorLeafDrawing, FloorDrawing, FrameDrawing, KeyShadowDrawing, LockBodyDrawing, StrikeDrawing, WallMarks } from "./entrance-artwork";
import { prepareGateDrawing } from "./gate-drawing";

import { RackIntroContext, RackIntroBridge, RACK_INTRO_TIMING, easeRackIntro } from "@/components/rack/rack-intro";

// Retain the previous intro's session marker so completed visits stay completed.
const doorEase = gsap.parseEase("power2.inOut");
const cameraEase = gsap.parseEase("power3.inOut");
const SESSION_KEY = "portfolio:firewall-gate:v1";
// Run before the gate markup is painted, so a fresh dark-theme visit starts on white.
const INTRO_BOOTSTRAP = `(() => {
  const shell = document.currentScript?.parentElement;
  if (!shell) return;
  try {
    if (location.hash || sessionStorage.getItem(${JSON.stringify(SESSION_KEY)}) === "complete") return;
  } catch { return; }
  shell.dataset.sshIntro = "pending";
  function dismiss(event) {
    if (!(event.target instanceof Element) || !event.target.closest("[data-gate-skip]")) return;
    shell.removeAttribute("data-ssh-intro");
    try { sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, "complete"); } catch {}
    cleanup();
  }
  function cleanup() {
    clearTimeout(watchdog);
    shell.removeEventListener("click", dismiss);
    shell.removeEventListener("ssh-gate-hydrated", cleanup);
  }
  const watchdog = setTimeout(() => {
    if (shell.dataset.sshIntro === "pending") shell.removeAttribute("data-ssh-intro");
    cleanup();
  }, 6000);
  shell.addEventListener("click", dismiss);
  shell.addEventListener("ssh-gate-hydrated", cleanup, { once: true });
})();`;

type Phase = "connecting" | "drawing" | "floor" | "lifting" | "held" | "inserting" | "turning" | "disengaging" | "opening" | "push-in" | "pullback";
type Drag = { pointer: number; x: number; y: number; startX: number; startY: number; moved: boolean; fromFloor: boolean };

class GateBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** The server-rendered portfolio is always present, including with no JavaScript. */
export function SSHKeyGate({ children }: { children: ReactNode }) {
  const shell = useRef<HTMLDivElement>(null);
  const home = useRef<HTMLDivElement>(null);
  const [intro] = useState(() => new RackIntroBridge());
  const [active, setActive] = useState(true);
  const dismiss = () => {
    shell.current?.removeAttribute("data-ssh-intro");
    shell.current?.dispatchEvent(new Event("ssh-gate-hydrated"));
    setActive(false);
  };
  return <RackIntroContext value={intro}>
    <div ref={shell} className="ssh-shell" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: INTRO_BOOTSTRAP }} />
      <GateBoundary onFail={dismiss}>
        {active && <GateOverlay homeRef={home} onComplete={dismiss} />}
      </GateBoundary>
      <div ref={home} className="ssh-home" data-ssh-home>{children}</div>
    </div>
  </RackIntroContext>;
}

function GateOverlay({ homeRef, onComplete }: { homeRef: RefObject<HTMLDivElement | null>; onComplete: () => void }) {
  const intro = useContext(RackIntroContext)!;
  const [phase, setPhase] = useState<Phase>("connecting");
  const phaseRef = useRef<Phase>("connecting");
  const doorClip = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null), leftPanel = useRef<HTMLDivElement>(null), rightPanel = useRef<HTMLDivElement>(null);
  const unlockButton = useRef<HTMLButtonElement>(null), keyArt = useRef<HTMLSpanElement>(null), keyTip = useRef<HTMLSpanElement>(null);
  const architecture = useRef<HTMLDivElement>(null), keyCarrier = useRef<HTMLDivElement>(null), keyShadow = useRef<HTMLSpanElement>(null);
  const keyButton = useRef<HTMLButtonElement>(null), skip = useRef<HTMLButtonElement>(null), keyhole = useRef<HTMLSpanElement>(null), latch = useRef<HTMLSpanElement>(null);
  const keyPose = useRef({ x: 0, y: 0, angle: 0, lift: 0 });
  const drag = useRef<Drag | null>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const interaction = useRef<gsap.core.Tween | null>(null);
  const focusFrame = useRef(0);
  const keyStart = useRef({ x: 0, y: 0 });
  const cameraTravel = useRef({ zoom: 1, rise: 0 });
  const drawingCleanup = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false), complete = useRef(false), restore = useRef<(() => void) | null>(null);
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const changePhase = (next: Phase) => { phaseRef.current = next; setPhase(next); };
  const paintKey = (x: number, y: number, angle = 0, lift = 1, scale = 1) => {
    keyPose.current = { x, y, angle, lift };
    if (keyButton.current) keyButton.current.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`;
    if (keyArt.current) keyArt.current.style.transform = `rotateX(${64 * (1 - lift)}deg) rotate(${-62 * (1 - lift)}deg)`;
    if (keyShadow.current) {
      keyShadow.current.style.opacity = String(.23 - .2 * lift);
      keyShadow.current.style.scale = String(1 + .5 * lift);
    }
  };
  const heldPosition = () => {
    const button = keyButton.current, hole = keyhole.current;
    if (!button || !hole) return { x: 0, y: -120 };
    // Offset from the CSS floor position; recompute on resize so a missed
    // drop always settles within reach of both the lock and the visitor.
    const box = button.getBoundingClientRect(), target = hole.getBoundingClientRect();
    return {
      x: keyPose.current.x + target.left + target.width / 2 - 55 - (box.left + box.width / 2),
      y: keyPose.current.y + target.top + target.height / 2 + 80 - box.top,
    };
  };
  const measureKeyStart = () => {
    const scene = dialog.current, button = keyButton.current;
    if (!scene || !button) return;
    keyStart.current = {
      x: (scene.clientWidth - button.offsetWidth) / 2 - button.offsetLeft,
      y: (scene.clientHeight - button.offsetHeight) / 2 - button.offsetTop,
    };
  };
  const measureCameraTravel = () => {
    const scene = dialog.current, doorway = doorClip.current?.parentElement;
    if (!scene || !doorway) return;
    cameraTravel.current = {
      zoom: Math.max(scene.clientWidth / doorway.offsetWidth, scene.clientHeight / doorway.offsetHeight) * 1.02,
      rise: (scene.clientHeight - doorway.offsetHeight) / 2 - doorway.offsetTop,
    };
  };
  const release = () => {
    const pointer = drag.current?.pointer;
    drag.current = null;
    keyButton.current?.removeAttribute("data-dragging");
    if (pointer !== undefined && keyButton.current?.hasPointerCapture(pointer)) keyButton.current.releasePointerCapture(pointer);
  };
  const cancel = () => {
    drawingCleanup.current?.();
    drawingCleanup.current = null;
    timeline.current?.kill();
    timeline.current = null;
    interaction.current?.kill();
    cancelAnimationFrame(focusFrame.current);
    intro.setOnReady(null);
    release();
  };
  const finish = (focus = true) => {
    if (complete.current) return;
    complete.current = true;
    cancel(); intro.setActive(false);
    try { intro.driver?.reset(); } catch { /* The homepage remains usable if the render context was lost. */ }
    intro.releaseWarmup();
    // Reset flushes the live canvas before the door layer can disappear.
    if (dialog.current) dialog.current.style.visibility = "hidden";
    restore.current?.(); restore.current = null;
    try { sessionStorage.setItem(SESSION_KEY, "complete"); } catch { /* Entry never depends on storage. */ }
    if (focus) {
      const target = homeRef.current?.querySelector<HTMLElement>("#hero-headline") ?? homeRef.current?.querySelector<HTMLElement>("main");
      if (target) {
        const old = target.getAttribute("tabindex");
        target.setAttribute("tabindex", "-1"); target.setAttribute("data-ssh-focus", ""); target.focus({ preventScroll: true });
        const restoreTabIndex = () => {
          target.removeAttribute("data-ssh-focus");
          if (old === null) target.removeAttribute("tabindex"); else target.setAttribute("tabindex", old);
        };
        // Removing tabindex while focused makes Chromium blur the heading.
        // Restore its original attribute on the next blur, with no global listener.
        if (document.activeElement === target) target.addEventListener("blur", restoreTabIndex, { once: true });
        else restoreTabIndex();
      }
    }
    onComplete();
  };
  const finishEvent = useEffectEvent((focus = true) => finish(focus));
  const bypassEvent = useEffectEvent(onComplete);
  const startDrawing = useEffectEvent((scene: HTMLElement, master: gsap.core.Timeline) => {
    measureKeyStart();
    return prepareGateDrawing(scene, master, {
      begin: () => changePhase("drawing"),
      drop: progress => {
        const { x, y } = keyStart.current;
        const impact = .72;
        const fall = Math.min(1, progress / impact);
        const settle = Math.max(0, (progress - impact) / (1 - impact));
        const bounce = 42 * settle * (1 - settle) ** 2;
        const upright = easeRackIntro((fall - .48) / .52);
        paintKey(x * (1 - easeRackIntro(fall)), y * (1 - fall * fall) - bounce,
          -14 * (1 - easeRackIntro(fall)) + 2.5 * upright * (1 - easeRackIntro(settle)),
          1 - upright + bounce / 48, .46 + .54 * easeRackIntro(fall));
      },
      done: () => {
        paintKey(0, 0, 0, 0);
        changePhase("floor");
        intro.releaseWarmup();
        if (document.activeElement === scene) {
          focusFrame.current = requestAnimationFrame(() => {
            if (phaseRef.current === "floor" && document.activeElement === scene) keyButton.current?.focus({ preventScroll: true });
          });
        }
      },
    });
  });
  const tweenKey = (from: typeof keyPose.current, to: typeof keyPose.current, duration: number, done?: () => void) => {
    interaction.current?.kill();
    if (reduced()) { paintKey(to.x, to.y, to.angle, to.lift); done?.(); return; }
    const pose = { ...from };
    interaction.current = gsap.to(pose, {
      ...to, duration, ease: "power2.out", onUpdate: () => paintKey(pose.x, pose.y, pose.angle, pose.lift), onComplete: done,
    });
  };
  const appendDoorShot = (master: gsap.core.Timeline, at: number, scene: HTMLElement) => {
    const shot = { time: 0 };
    const { doors, pushAt, push, pullAt, pullback } = RACK_INTRO_TIMING;
    const duration = pullAt + pullback;
    let driver: typeof intro.driver;
    master.call(() => {
      driver = intro.driver;
      if (!driver) intro.setActive(false);
      scene.style.setProperty("--ssh-interior-opacity", driver ? "0" : "1");
      changePhase("opening");
    }, [], at);
    master.to(shot, { time: duration, duration, ease: "none", onUpdate: () => {
      const t = shot.time;
      const opening = doorEase(Math.min(1, t / doors));
      const pushProgress = cameraEase(Math.max(0, Math.min(1, (t - pushAt) / push)));
      const pullProgress = cameraEase(Math.max(0, Math.min(1, (t - pullAt) / pullback)));
      const nextPhase = t < pushAt ? "opening" : t < pullAt ? "push-in" : "pullback";
      if (phaseRef.current !== nextPhase) changePhase(nextPhase);
      const angle = opening * 93;
      if (leftPanel.current) leftPanel.current.style.transform = `rotateY(${angle}deg)`;
      if (rightPanel.current) rightPanel.current.style.transform = `rotateY(${-angle}deg)`;
      if (keyCarrier.current) keyCarrier.current.style.transform = `rotateY(${angle}deg)`;
      if (architecture.current) {
        const { zoom, rise } = cameraTravel.current;
        architecture.current.style.transform = `translate3d(0,${rise * pushProgress}px,0) scale(${1 + (zoom - 1) * pushProgress})`;
        architecture.current.style.opacity = String(1 - easeRackIntro((pushProgress - .84) / .16));
      }
      scene.setAttribute("data-open-progress", String(opening));
      scene.setAttribute("data-shot", nextPhase === "opening" ? "doorway" : nextPhase);
      scene.setAttribute("data-shot-progress", String(nextPhase === "opening" ? opening : nextPhase === "push-in" ? pushProgress : pullProgress));
      if (driver && driver === intro.driver) {
        try { driver.paint({ push: pushProgress, pullback: pullProgress }); return; }
        catch {
          intro.setActive(false);
          try { driver.reset(); } catch { /* Continue the handoff over the static homepage. */ }
          driver = null;
        }
      }
      scene.style.setProperty("--ssh-interior-opacity", String(1 - pullProgress));
    } }, at);
    master.call(() => finish(), [], at + duration);
  };
  const unlock = () => {
    if (phaseRef.current !== "held") return;
    release();
    interaction.current?.kill();
    if (reduced()) { finish(); return; }
    const master = timeline.current, scene = dialog.current;
    const tip = keyTip.current?.getBoundingClientRect(), target = keyhole.current?.getBoundingClientRect();
    if (!master || !scene || !tip || !target) { finish(); return; }
    measureCameraTravel();
    changePhase("inserting");
    const pose = { ...keyPose.current };
    const x = pose.x + target.left + (target.width - tip.width) / 2 - tip.left;
    const y = pose.y + target.top + (target.height - tip.height) / 2 - tip.top;
    const at = master.duration();
    const paint = () => paintKey(pose.x, pose.y, pose.angle);
    master.to(pose, { x, y, duration: .25, ease: "power2.inOut", onUpdate: paint }, at)
      .to(pose, { y: y - 5, duration: .10, ease: "power2.out", onUpdate: paint }, at + .23)
      .to(pose, { angle: 90, duration: .24, ease: "power2.inOut", onStart: () => changePhase("turning"), onUpdate: paint }, at + .31)
      .to(scene.querySelectorAll(".ssh-title, .ssh-instruction"), { opacity: 0, duration: .13, ease: "power2.out" }, at + .39)
      .call(() => { changePhase("disengaging"); skip.current?.focus({ preventScroll: true }); }, [], at + .52)
      .to(latch.current, { x: -44, duration: .18, ease: "power3.out" }, at + .52);
    appendDoorShot(master, at + .70, scene);
    master.play();
  };
  const pickUp = () => {
    if (phaseRef.current !== "floor") return;
    changePhase("lifting");
    const to = heldPosition();
    tweenKey(keyPose.current, { ...to, angle: 0, lift: 1 }, .32, () => {
      changePhase("held"); unlockButton.current?.focus({ preventScroll: true });
    });
  };

  useLayoutEffect(() => {
    const scene = dialog.current;
    const shell = scene?.parentElement;
    const content = shell?.querySelector<HTMLElement>("[data-ssh-home]");
    if (!scene || !shell?.hasAttribute("data-ssh-intro") || !content || location.hash) {
      queueMicrotask(() => bypassEvent());
      return;
    }
    if (getComputedStyle(scene).position !== "fixed") {
      queueMicrotask(() => finishEvent(false));
      return; // Stylesheet failure must never lock an otherwise usable page.
    }
    const originalInert = content.inert, originalAria = content.getAttribute("aria-hidden");
    const bodyOverflow = document.body.style.overflow, bodyPadding = document.body.style.paddingRight;
    const overscroll = document.documentElement.style.overscrollBehavior;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    content.inert = true; content.setAttribute("aria-hidden", "true");
    shell.setAttribute("data-ssh-intro", "active");
    shell.dispatchEvent(new Event("ssh-gate-hydrated"));
    if (scrollbar) document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbar}px`;
    document.body.style.overflow = "hidden"; document.documentElement.style.overscrollBehavior = "none";
    const cleanup = () => {
      content.inert = originalInert;
      if (originalAria === null) content.removeAttribute("aria-hidden"); else content.setAttribute("aria-hidden", originalAria);
      document.body.style.overflow = bodyOverflow; document.body.style.paddingRight = bodyPadding;
      document.documentElement.style.overscrollBehavior = overscroll;
    };
    intro.setActive(!reduced());
    if (intro.active) intro.holdWarmup();
    restore.current = cleanup;
    scene.focus({ preventScroll: true });
    const master = gsap.timeline({ paused: true });
    timeline.current = master;
    drawingCleanup.current = startDrawing(scene, master);
    return () => {
      drawingCleanup.current?.(); drawingCleanup.current = null;
      master.kill(); timeline.current = null;
      interaction.current?.kill(); cancelAnimationFrame(focusFrame.current);
      intro.setActive(false); intro.driver?.reset(); intro.releaseWarmup(); cleanup(); restore.current = null;
    };
  }, [homeRef, intro]);

  const resizeEvent = useEffectEvent(() => {
    if (phaseRef.current === "drawing" || phaseRef.current === "connecting") measureKeyStart();
    if (["opening", "push-in", "pullback"].includes(phaseRef.current)) measureCameraTravel();
    if (phaseRef.current === "held" && !drag.current) {
      interaction.current?.kill();
      const to = heldPosition(); paintKey(to.x, to.y);
    }
  });

  // Effect events keep accessibility listeners current without reinstalling them.
  useEffect(() => {
    if (!dialog.current?.parentElement?.hasAttribute("data-ssh-intro")) return;
    const capturedKey = keyButton.current;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); finishEvent(); }
      if (event.key === "Tab") {
        const options = phaseRef.current === "floor" ? [keyButton.current, skip.current]
          : phaseRef.current === "held" ? [keyButton.current, unlockButton.current, skip.current] : [skip.current];
        const available = options.filter((node): node is HTMLButtonElement => !!node);
        const index = available.indexOf(document.activeElement as HTMLButtonElement);
        const next = available[(index + (event.shiftKey ? -1 : 1) + available.length) % available.length];
        event.preventDefault(); next?.focus({ preventScroll: true });
      }
    };
    const focus = (event: FocusEvent) => {
      if (!complete.current && !dialog.current?.contains(event.target as Node)) skip.current?.focus({ preventScroll: true });
    };
    const hash = () => { if (location.hash) finishEvent(false); };
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const motionChanged = () => {
      if (!motion.matches) return;
      if (["inserting", "turning", "disengaging", "opening", "push-in", "pullback"].includes(phaseRef.current)) finishEvent();
      else interaction.current?.progress(1);
    };
    motion.addEventListener("change", motionChanged);
    document.addEventListener("keydown", key, true); document.addEventListener("focusin", focus); window.addEventListener("hashchange", hash); window.addEventListener("resize", resizeEvent);
    return () => {
      motion.removeEventListener("change", motionChanged);
      document.removeEventListener("keydown", key, true); document.removeEventListener("focusin", focus); window.removeEventListener("hashchange", hash); window.removeEventListener("resize", resizeEvent);
      interaction.current?.kill();
      cancelAnimationFrame(focusFrame.current);
      intro.setOnReady(null);
      const pointer = drag.current?.pointer; drag.current = null;
      if (pointer !== undefined && capturedKey?.hasPointerCapture(pointer)) capturedKey.releasePointerCapture(pointer);
    };
  }, [intro]);

  const down = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary || !["floor", "held"].includes(phaseRef.current)) return;
    interaction.current?.kill(); suppressClick.current = false;
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: keyPose.current.x, startY: keyPose.current.y, moved: false, fromFloor: phaseRef.current === "floor" };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.setAttribute("data-dragging", "true");
  };
  const nearLock = () => {
    const tip = keyTip.current?.getBoundingClientRect(), hole = keyhole.current?.getBoundingClientRect();
    return !!tip && !!hole && Math.hypot(tip.left + tip.width / 2 - (hole.left + hole.width / 2), tip.top + tip.height / 2 - (hole.top + hole.height / 2)) <= 34;
  };
  const move = (event: ReactPointerEvent<HTMLButtonElement>, snap = true) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const dx = event.clientX - current.x, dy = event.clientY - current.y;
    if (Math.hypot(dx, dy) > 6) current.moved = true;
    if (!current.moved) return;
    suppressClick.current = true;
    if (current.fromFloor && phaseRef.current === "floor") {
      if (dy > -8) return; // A lateral floor nudge does not pick the key up.
      changePhase("held");
    }
    const lift = current.fromFloor ? Math.max(keyPose.current.lift, Math.min(1, Math.max(0, -dy / 48))) : 1;
    paintKey(current.startX + dx, current.startY + dy, 0, reduced() ? 1 : lift);
    if (snap && phaseRef.current === "held" && lift === 1 && !(reduced() && current.fromFloor) && nearLock()) unlock();
  };
  const up = (event: ReactPointerEvent<HTMLButtonElement>, canceled = false) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (!canceled) move(event, false); // Include coalesced touch release coordinates.
    suppressClick.current = current.moved || canceled;
    release();
    if (!current.moved && !canceled) return; // Native click only picks up.
    if (!canceled && phaseRef.current === "held" && !(reduced() && current.fromFloor) && nearLock()) unlock();
    else {
      const held = phaseRef.current === "held", to = held ? heldPosition() : { x: 0, y: 0 };
      tweenKey(keyPose.current, { ...to, angle: 0, lift: held ? 1 : 0 }, .24);
    }
  };
  const busy = phase !== "floor" && phase !== "held";
  const preparing = phase === "connecting" || phase === "drawing";
  const preventRepeat = (event: React.KeyboardEvent<HTMLButtonElement>) => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
  const keyPath = "M47 12H57V25H70V33H57V43H66V51H57V62A20 20 0 1 1 47 62Z M44 82a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z";
  return <div ref={dialog} className="ssh-overlay font-technical font-normal" role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="ssh-gate-title" aria-describedby={preparing ? "ssh-gate-loading" : "ssh-gate-instruction"} data-ssh-gate data-state={phase} data-open-progress="0">
    <div className="ssh-dark-interior" aria-hidden="true" />
    <div className="ssh-paper" aria-hidden="true" />
    <div ref={architecture} className="ssh-architecture">
      <div className="ssh-frame" aria-hidden="true">
        <div className="ssh-wall-top" /><div className="ssh-wall-left" /><div className="ssh-wall-right" />
        <WallMarks />
        <div className="ssh-frame-portal"><FrameDrawing /></div>
      </div>
      <div className="ssh-doorway" data-gate-doorway>
        <div ref={doorClip} className="ssh-door-clip" data-gate-door-clip>
          <div ref={leftPanel} className="ssh-panel ssh-panel-left" data-gate-panel="left" aria-hidden="true">
            <DoorLeafDrawing side="left" />
            <div className="ssh-lock ssh-lock-left" data-gate-ink="lock">
              <LockBodyDrawing />
              <span ref={latch} className="ssh-latch" data-gate-latch />
              <span ref={keyhole} className="ssh-keyhole" data-gate-keyhole>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a4 4 0 0 0-2.2 7.3L9 19h6l-.8-6.7A4 4 0 0 0 12 5Z" fill="#fff" /><path d="M5 4Q12-1 19 5M4 17q5 7 15 1" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth=".6" /></svg>
              </span>
            </div>
          </div>
          <div ref={rightPanel} className="ssh-panel ssh-panel-right" data-gate-panel="right" aria-hidden="true">
            <DoorLeafDrawing side="right" />
            <div className="ssh-lock ssh-lock-right" data-gate-ink="lock"><StrikeDrawing /></div>
          </div>
        </div>
      </div>
      <div className="ssh-floor" data-gate-floor aria-hidden="true">
        <FloorDrawing />
        <span ref={keyShadow} className="ssh-key-shadow"><KeyShadowDrawing /></span>
      </div>
      <div className="ssh-key-clip"><div ref={keyCarrier} className="ssh-key-carrier">
        <button ref={keyButton} type="button" className="ssh-key" aria-label={preparing ? "Golden key" : phase === "floor" ? "Pick up the key" : "Held key"} aria-describedby="ssh-gate-instruction" aria-disabled={busy} tabIndex={busy ? -1 : 0} data-gate-key
          onKeyDown={preventRepeat}
          onPointerDown={down} onPointerMove={event => move(event)} onPointerUp={event => up(event)} onPointerCancel={event => up(event, true)}
          onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) up(event, true); }}
          onClick={event => {
            if (event.detail !== 0 && suppressClick.current) { suppressClick.current = false; return; }
            if (phaseRef.current === "floor") pickUp(); else if (phaseRef.current === "held") unlockButton.current?.focus({ preventScroll: true });
          }}>
          <span ref={keyArt} className="ssh-key-object">
            <svg viewBox="0 0 104 104" width="104" height="104" aria-hidden="true">
              <path d={keyPath} fill="#000" fillOpacity=".7" fillRule="evenodd" transform="translate(0 4)" />
              <path d={keyPath} fill="#F6B94F" fillRule="evenodd" stroke="#000" strokeOpacity=".7" strokeWidth=".65" />
              <path d="m49 34 5 3m-6 6 6 3m-6 8 6 3M38 88l6 6m18-3 4-6m-8-12 8 5" stroke="#000" strokeOpacity=".3" strokeWidth=".65" fill="none" />
              <path d="M50 14v48M42 94c-9-7-8-18-1-24" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1" />
            </svg>
            <span ref={keyTip} className="ssh-key-tip" data-gate-key-tip />
          </span>
        </button>
      </div></div>
    </div>
    <div className="ssh-drawing-guides" aria-hidden="true" />
    <div className="ssh-connection" aria-hidden={!preparing}>
      <ConnectionDrawing />
      <div id="ssh-gate-loading" className="ssh-connection-status">
        <p>ESTABLISHING CONNECTION</p>
        <progress className="sr-only" aria-label="Connection readiness" value={0} max={2} />
        <span className="ssh-connection-progress" aria-hidden="true"><span className="ssh-progress-fill" /></span>
      </div>
    </div>
    <h2 id="ssh-gate-title" className="ssh-title" data-gate-ink="title">SSH KEY GATE</h2>
    <button ref={unlockButton} type="button" className="ssh-unlock" aria-label="Insert and turn key" aria-describedby="ssh-gate-instruction" aria-disabled={phase !== "held"} tabIndex={phase === "held" ? 0 : -1} data-gate-unlock
      onKeyDown={preventRepeat} onClick={unlock} />
    <p id="ssh-gate-instruction" className="ssh-instruction" data-gate-ink="instruction" aria-live="polite">{preparing || phase === "floor" ? "Pick up the key" : phase === "lifting" || phase === "held" ? "Insert the key" : "Connecting…"}</p>
    <button ref={skip} type="button" className="ssh-skip" data-gate-skip onClick={() => finish()}>Skip intro <span aria-hidden="true">↗</span></button>
  </div>;
}
