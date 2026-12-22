"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { modes, preference, selectGraphics, startGraphics, subscribeGraphics } from "./graphics";
import { installContactScroll } from "./contact-scroll";
import "./workspace-nav.css";

const workspaces = [
  { id: "about", number: "01", label: "About" },
  { id: "projects", number: "02", label: "Projects" },
  { id: "contact", number: "03", label: "Contact" },
] as const;

function subscribeToHash(onChange: () => void) {
  let frame = 0;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; onChange(); });
  };
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("projectsphasechange", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("projectsphasechange", onChange);
    cancelAnimationFrame(frame);
  };
}

function getWorkspace() {
  // The introduction has no workspace. Hash history remains native, while the
  // current link follows the section actually below the floating navigation.
  const transition = document.querySelector<HTMLElement>("[data-projects-pinned]");
  if (transition?.dataset.projectsActive === "true") {
    return transition.dataset.projectsPhase === "showcase" ? "projects" : "about";
  }
  // The real showcase overlaps the final About pin, including direct links.
  const projects = document.getElementById("projects");
  const rect = projects?.getBoundingClientRect();
  if (projects && rect && rect.top <= 128 && rect.bottom > 128 && getComputedStyle(projects).visibility !== "hidden") return "projects";
  return workspaces.find(({ id }) => {
    const section = document.getElementById(id)?.getBoundingClientRect();
    return section && section.top <= 128 && section.bottom > 128;
  })?.id ?? null;
}

export function WorkspaceNav() {
  useEffect(installContactScroll, []);
  const current = useSyncExternalStore(
    subscribeToHash,
    getWorkspace,
    () => null,
  );
  useEffect(startGraphics, []);
  const index = workspaces.findIndex(item => item.id === current);
  return (
    <nav aria-label="Portfolio workspaces" className="ink-nav ink-panel relative mx-auto w-full max-w-2xl p-1 font-sans">
      <InkFrame />
      <ul className="relative isolate grid grid-cols-3 gap-1">
        <li aria-hidden="true" className="ink-marker pointer-events-none absolute inset-y-0 left-0 -z-10"
          style={{
            width: "calc((100% - .5rem) / 3)",
            opacity: index < 0 ? 0 : 1,
            transform: `translateX(calc(${index * 100}% + ${index * .25}rem))`,
          }}>
          <Hatching />
        </li>
        {workspaces.map(({ id, number, label }) => (
          <li key={id} className="min-w-0">
            <a href={`#${id}`} aria-current={current === id ? "location" : undefined}
              className="group relative flex min-h-14 items-center justify-center px-1 py-2 sm:min-h-12 sm:px-3">
              <span className="flex w-full flex-col items-center justify-center gap-1 motion-safe:group-active:translate-y-px sm:flex-row sm:gap-2">
                <span className="font-mono text-[10px] leading-none sm:text-xs">{number}</span>
                <span className="whitespace-nowrap text-xs leading-5 font-medium sm:text-sm">{label}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <GraphicsSetting />
    </nav>
  );
}

function InkFrame() {
  return <svg aria-hidden="true" className="ink-frame" viewBox="0 0 360 100" preserveAspectRatio="none">
    <path vectorEffect="non-scaling-stroke" d="M.6 1.1Q87 -.1 189 .7L359 .45 359.5 46 359 99.4Q242 98.9 151 99.5L.8 99 .45 60Z" />
    <path vectorEffect="non-scaling-stroke" strokeWidth=".75" d="M0 23 .8 .3 51 .3M302 99.9 360 99 359.8 77" />
  </svg>;
}

function Hatching() {
  return <svg aria-hidden="true" className="ink-hatch" viewBox="0 0 32 14" fill="none" stroke="currentColor">
    <path d="M1 13 8 6M6 13 17 2M12 13 24 1M18 13 30 1M24 13 31 6M9 10l3 3M12 7l6 6M16 5l7 7M22 5l5 5" />
  </svg>;
}

const qualityArt = {
  Auto: ["Adaptive rendering", "M5 8a8 8 0 0 1 14-1l1 3m0-5v5l-5-1M19 16a8 8 0 0 1-14 1l-1-3m0 5v-5l5 1M12 8l1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2Z"],
  High: ["Full visual experience", "M3 10l4-6h10l4 6-9 11Zm0 0h18M7 4l2 6 3 11 3-11 2-6M9 10l3-6 3 6"],
  Balanced: ["Quality meets speed", "M12 3v17M7 21h10M3 7l9-2 9 2M6 6l-4 9h8L6 6Zm12 0-4 9h8l-4-9ZM2 15q4 5 8 0m4 0q4 5 8 0"],
  Performance: ["Lightweight rendering", "M14 2 6 13h6l-2 9 10-13h-7l1-7ZM2 8h4M1 11h2m13 6h5m-7 3h4"],
  Minimal: ["Less motion", "M3 21 16 8M5 19C0 8 12 5 21 3c-1 10-4 18-16 16ZM10 14h5"],
};

function GraphicsSetting() {
  const mode = useSyncExternalStore(subscribeGraphics, preference, () => "Auto" as const);
  const [open, setOpen] = useState(false);
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const initialIndex = useRef(0);

  function show(index: number) {
    initialIndex.current = index;
    setOpen(true);
  }
  function dismiss() {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const selected = menu.current?.querySelectorAll("button")[initialIndex.current];
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: "nearest" });
    const outside = (event: Event) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const items = menu.current!.querySelectorAll("button");
    const current = Array.from(items).indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    switch (event.key) {
      case "ArrowDown": next = (current + 1) % items.length; break;
      case "ArrowUp": next = (current + items.length - 1) % items.length; break;
      case "Home": next = 0; break;
      case "End": next = items.length - 1; break;
      case "Escape": event.preventDefault(); dismiss(); return;
      case "Tab": dismiss(); return;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)
          next = modes.findIndex(value => value.toLowerCase().startsWith(event.key.toLowerCase()));
    }
    if (next < 0) return;
    event.preventDefault();
    items[next].focus({ preventScroll: true });
    items[next].scrollIntoView({ block: "nearest" });
  }

  return <div ref={container} className="ink-settings absolute right-0 top-full mt-1 lg:left-full lg:right-auto lg:top-0 lg:ml-2 lg:mt-0">
    <button type="button" ref={trigger} className="ink-panel ink-toggle" aria-label="Graphics quality"
      title={`Graphics quality - ${mode}`} aria-haspopup="menu" aria-controls={id} aria-expanded={open}
      onClick={() => open ? dismiss() : show(modes.indexOf(mode))}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          show(event.key === "ArrowDown" ? 0 : modes.length - 1);
        }
        if (event.key === "Escape" && open) dismiss();
      }}>
      <InkFrame />
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M3 7.4 6 7m5-.2 10-.2M3 17l10-.4m5 0 3-.3" />
        <circle cx="8.5" cy="7" r="2.5" /><circle cx="15.5" cy="16.6" r="2.5" />
      </svg>
    </button>
    <div ref={menu} id={id} role="menu" aria-label="Graphics quality" inert={!open}
      className="ink-panel quality-menu" onKeyDown={navigate}>
      <InkFrame />
      <div className="quality-title font-technical" aria-hidden="true">GRAPHICS QUALITY<Hatching /></div>
      <div className="quality-list" role="none">
        {modes.map((value, i) => {
          const [description, path] = qualityArt[value];
          return <button key={value} type="button" role="menuitemradio" tabIndex={-1}
            aria-checked={value === mode} className="quality-option"
            style={{ transitionDelay: `${(open ? i : modes.length - 1 - i) * 13}ms` }}
            onClick={() => { selectGraphics(value); dismiss(); }}>
            <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
              <path d={path} />
            </svg>
            <span><strong>{value}</strong><small>{description}</small></span>
            {value === mode && <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <path d="M1 10 3 8l4 3.7Q13 5 19 2L8 17H6Z" />
            </svg>}
          </button>;
        })}
      </div>
    </div>
  </div>;
}
