"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { subscribeTheme } from "./theme";
import { observeScene } from "./graphics";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PROJECT_PATHS, PROJECT_STROKE, PROJECT_WORD } from "@/data/project-title-outlines";
import { DeferredTopography } from "./deferred-topography";
import { createProjectSwarm } from "./project-swarm";
import "./projects-transition.css";

gsap.registerPlugin(ScrollTrigger);

// Camera coordinates are in font-outline units; the SVG viewport never scales.
function restingFrame(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  const viewWidth = Math.max(PROJECT_WORD.width / .88, PROJECT_WORD.height / .7 * aspect);
  return { x: PROJECT_WORD.width / 2, y: PROJECT_WORD.height / 2, width: viewWidth, aspect };
}

export function ProjectsTransition({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = root.current;
    const stage = host?.querySelector<HTMLElement>(".projects-title-scene");
    const title = stage?.querySelector<SVGSVGElement>(".projects-zoom-word");
    const outlines = title?.querySelector<SVGGElement>("[data-title-outlines]");
    if (!host || !stage || !title || !outlines) return;
    const track = stage.parentElement!;
    const canvas = stage.querySelector<HTMLCanvasElement>(".projects-swarm")!;
    const media = gsap.matchMedia();
    let frame = restingFrame(stage.clientWidth, stage.clientHeight);
    const camera = { x: frame.x, y: frame.y, zoom: 1, rotation: 0 };
    let targetZoom = 1;
    const draw = () => {
      const width = frame.width / camera.zoom, height = width / frame.aspect;
      title.setAttribute("viewBox", `${camera.x - width / 2} ${camera.y - height / 2} ${width} ${height}`);
      outlines.setAttribute("transform", `rotate(${camera.rotation} ${PROJECT_STROKE.x} ${PROJECT_STROKE.y})`);
    };
    const rest = () => {
      frame = restingFrame(stage.clientWidth, stage.clientHeight);
      Object.assign(camera, { x: frame.x, y: frame.y, zoom: 1, rotation: 0 });
      draw();
    };
    rest();
    const observer = new ResizeObserver(() => {
      if (!host.hasAttribute("data-projects-pinned")) rest();
    });
    observer.observe(stage);

    media.add("(prefers-reduced-motion: reduce)", () => {
      gsap.fromTo(title, { opacity: 1 }, {
        opacity: 0, ease: "none",
        scrollTrigger: { trigger: stage, start: "top top", end: "bottom top", scrub: true },
      });
    });

    media.add("(prefers-reduced-motion: no-preference)", () => {
        let swarm: ReturnType<typeof createProjectSwarm> = null;
        const unsubscribeTheme = subscribeTheme(() => swarm?.refreshTheme());
        let prepared = false;
        const prepare = () => {
          if (prepared) return;
          prepared = true;
          preload.disconnect();
          swarm = createProjectSwarm(canvas);
          swarm?.resize();
        };
        const preload = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) prepare();
        }, { rootMargin: "700px" });
        preload.observe(track);

        function measure() {
          swarm?.resize();
          frame = restingFrame(stage!.clientWidth, stage!.clientHeight);
          // Keep the final camera safely inside the stem even with its tilt.
          const width = PROJECT_STROKE.thickness * .65 * Math.min(1, frame.aspect);
          targetZoom = frame.width / width;
          host!.dataset.zoomTarget = "E / solid vertical stroke";
        }
        measure();
        host.setAttribute("data-projects-pinned", "true");
        type Phase = "title" | "takeover" | "showcase";
        let state: Phase = "title";
        let active = false;
        let visible = false;
        const publish = () => {
          if (host.dataset.projectsPhase === state && host.dataset.projectsActive === String(active)) return;
          host.dataset.projectsPhase = state;
          host.dataset.projectsActive = String(active);
          window.dispatchEvent(new Event("projectsphasechange"));
        };

        function tick(_time: number, deltaMs: number) {
          swarm?.advance(Math.min(deltaMs, 64) / 1000);
        }
        const syncFlight = () => {
          if (visible && swarm && state === "takeover") gsap.ticker.add(tick);
          else gsap.ticker.remove(tick);
        };
        const unwatch = observeScene(stage, inView => {
          visible = inView;
          syncFlight();
        });

        // Scale by a ratio per scroll step. Interpolate the camera in viewBox
        // space so the E stays in frame as the rest of the word comes back.
        let lastZoom = -1;
        const zoom = (progress: number) => {
          if (progress === lastZoom) return;
          lastZoom = progress;
          camera.zoom = targetZoom ** (progress ** 1.3);
          const travel = (1 - 1 / camera.zoom) / (1 - 1 / targetZoom);
          camera.x = frame.x + (PROJECT_STROKE.x - frame.x) * travel;
          camera.y = frame.y + (PROJECT_STROKE.y - frame.y) * travel;
          camera.rotation = -6 * progress;
          draw();
        };

        const projects = host.querySelector<HTMLElement>("#projects")!;
        // Extend the camera path while preserving the swarm's scroll distance.
        const zoomEnd = .46;
        const swarmStart = .12;
        const playhead = { position: 0 };
        const render = () => {
          const p = playhead.position;
          const swarmProgress = swarmStart + (1 - swarmStart) *
            Math.max(0, (p - zoomEnd) / (1 - zoomEnd));
          // Hold the camera inside the letter during the swarm, so the first
          // frame going back is the same close-up as the last frame going in.
          zoom(Math.min(1, p / zoomEnd));
          const previous = state;
          // Let the real heading and cards show through the final reveal.
          stage.style.opacity = String(gsap.utils.clamp(0, 1, (1 - swarmProgress) / .12));
          if (p >= 1) {
            state = "showcase";
          } else if (p >= zoomEnd) {
            state = "takeover";
            prepare();
            swarm?.reveal(swarmProgress);
          } else {
            state = "title";
          }
          if (state !== previous) {
            if (state === "takeover") swarm?.advance(0);
            else swarm?.reset();
            syncFlight();
          }
          publish();
        };
        // Smooth only the visual playhead. The native scroll position and
        // the physical ends of the sticky track always take precedence.
        const scrub = gsap.quickTo(playhead, "position", {
          duration: 1.15, ease: "power1.out", onUpdate: render,
        });
        let target = 0;
        const control = () => {
          const distance = Math.max(1, track.offsetHeight - stage.clientHeight);
          const remaining = projects.getBoundingClientRect().top;
          active = remaining > .5 && remaining <= distance;
          const next = remaining <= .5 ? 1 : Math.max(0, 1 - remaining / distance);
          // Release the overlay immediately at Projects. At the other end
          // keep unwinding the zoom while the heading is still on screen.
          if (next === 1 || remaining >= distance + stage.clientHeight) {
            scrub.tween.pause();
            target = next;
            if (playhead.position !== next) {
              playhead.position = next;
              render();
            } else publish();
            return;
          }
          if (next === target) {
            publish();
            return;
          }
          target = next;
          const inTitle = next < zoomEnd;
          // A fast upward scroll can cross the entire swarm in one event.
          // Skip its scrub delay and spend the return motion on the word.
          const from = inTitle ? Math.min(zoomEnd, playhead.position) : playhead.position;
          scrub.tween.duration(inTitle ? 1.1 : 1.15);
          scrub(next, from);
        };
        const trigger = ScrollTrigger.create({
          id: "projects-handoff", trigger: track, start: "top top",
          end: () => "+=" + (track.offsetHeight - stage.clientHeight),
          onRefresh: () => {
            measure();
            lastZoom = -1;
            render();
            control();
            draw();
          },
        });
        window.addEventListener("scroll", control, { passive: true });
        control();

        const jumpToShowcase = () => {
          const top = scrollY + track.getBoundingClientRect().bottom - stage.clientHeight;
          window.scrollTo({ top, behavior: "instant" });
          trigger.update();
          control();
        };
        const hash = () => { if (location.hash === "#projects") jumpToShowcase(); };
        let closingDialog: HTMLDialogElement | null = null;
        const anchor = (event: MouseEvent) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
          if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
          const url = new URL(link.href, location.href);
          if (url.origin !== location.origin || url.pathname !== location.pathname) return;
          if (url.hash === "#contact" && link.closest("nav") && !event.defaultPrevented) {
            const contact = document.getElementById("contact");
            if (!contact) return;
            event.preventDefault();
            if (location.hash !== url.hash) history.pushState(null, "", url.hash);
            contact.scrollIntoView({ behavior: "instant" });
            return;
          }
          if (url.hash !== "#projects") return;
          if (event.defaultPrevented || link.closest("dialog[open]")) {
            // The container owns its close animation. Finish the same direct
            // jump afterward, even if #projects was already the current hash.
            const dialog = link.closest("dialog");
            if (dialog?.open) {
              closingDialog = dialog;
              dialog.addEventListener("close", jumpToShowcase, { once: true });
            }
            return;
          }
          event.preventDefault();
          if (location.hash !== "#projects") history.pushState(null, "", "#projects");
          jumpToShowcase();
        };
        document.addEventListener("click", anchor, true);
        window.addEventListener("hashchange", hash);
        ScrollTrigger.refresh();
        hash();
        return () => {
          document.removeEventListener("click", anchor, true);
          window.removeEventListener("hashchange", hash);
          closingDialog?.removeEventListener("close", jumpToShowcase);
          host!.removeAttribute("data-projects-pinned");
          host!.removeAttribute("data-zoom-target");
          host!.removeAttribute("data-projects-phase");
          host!.removeAttribute("data-projects-active");
          window.removeEventListener("scroll", control);
          scrub.tween.kill();
          stage.style.removeProperty("opacity");
          unsubscribeTheme();
          preload.disconnect();
          unwatch();
          gsap.ticker.remove(tick);
          canvas.width = canvas.height = 1;
          rest();
          window.dispatchEvent(new Event("projectsphasechange"));
        };
    });
    return () => { observer.disconnect(); media.revert(); rest(); };
  }, []);

  return <div ref={root} className="projects-transition" data-contour-surface>
    <DeferredTopography />
    {children}
  </div>;
}

export function ProjectsTitle() {
  const initial = restingFrame(1600, 900);
  const height = initial.width / initial.aspect;
  return <div className="projects-track" aria-hidden="true">
    <div className="projects-title-scene">
      <svg className="projects-zoom-word" viewBox={`${initial.x - initial.width / 2} ${initial.y - height / 2} ${initial.width} ${height}`} preserveAspectRatio="xMidYMid meet">
        <title>PROJECT</title>
        <g data-title-outlines fill="currentColor">
          {PROJECT_PATHS.map((d, index) => <path key={index} d={d} />)}
        </g>
      </svg>
      <canvas className="projects-swarm" aria-hidden="true" />
    </div>
  </div>;
}
