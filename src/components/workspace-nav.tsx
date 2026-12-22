"use client";

import { useEffect, useSyncExternalStore } from "react";
import { modes, preference, selectGraphics, startGraphics, subscribeGraphics } from "./graphics";
import { installContactScroll } from "./contact-scroll";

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
        <nav
          aria-label="Portfolio workspaces"
          className="relative mx-auto w-full max-w-2xl border border-hero-ink/20 bg-hero-background/95 p-1 font-sans"
        >
          <ul className="relative isolate grid grid-cols-3 gap-1">
            <li aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 -z-10 bg-workspace-amber transition-transform duration-200 motion-reduce:transition-none" style={{ width: "calc((100% - .5rem) / 3)", opacity: index < 0 ? 0 : 1, transform: `translateX(calc(${index * 100}% + ${index * .25}rem))` }} />
            {workspaces.map(({ id, number, label }) => {
              const active = current === id;

              return (
                <li key={id} className="min-w-0">
                  <a
                    href={`#${id}`}
                    aria-current={active ? "location" : undefined}
                    className={`group relative isolate flex min-h-14 items-center justify-center px-1 py-2 outline-offset-2 transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-hero-ink motion-reduce:transition-none sm:min-h-12 sm:px-3 ${
                      active
                        ? "text-black"
                        : "text-hero-ink/65 hover:bg-hero-ink/5 hover:text-hero-ink"
                    }`}
                  >
                    <span
                      tabIndex={-1}
                      className="flex w-full flex-col items-center justify-center gap-1 motion-safe:group-active:translate-y-px sm:flex-row sm:gap-2"
                    >
                      <span className="font-mono text-[10px] leading-none sm:text-xs">
                        {number}
                      </span>
                      <span className="whitespace-nowrap text-xs leading-5 font-medium sm:text-sm">
                        {label}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
          <GraphicsSetting />
        </nav>
  );
}

function GraphicsSetting() {
  const mode = useSyncExternalStore(subscribeGraphics, preference, () => "Auto" as const);
  return <label title={`Graphics quality - ${mode}`} className="absolute right-0 top-full mt-1 grid size-8 place-items-center border border-hero-ink/20 bg-hero-background/95 text-hero-ink focus-within:outline-2 lg:left-full lg:top-0 lg:ml-2 lg:mt-0">
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
      <path d="M1 4h4m3 0h7M1 12h7m3 0h4" />
      <circle cx="6.5" cy="4" r="1.5" /><circle cx="9.5" cy="12" r="1.5" />
    </svg>
    <select aria-label="Graphics quality" className="absolute inset-0 size-full cursor-pointer opacity-0" value={mode} onChange={event => selectGraphics(event.target.value)}>
      {modes.map(value => <option key={value}>{value}</option>)}
    </select>
  </label>;
}
