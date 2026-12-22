"use client";

import dynamic from "next/dynamic";
import { RACK_STAGE_SIZE } from "./rack/rack-layout";
import { Component, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RackIntroContext } from "./rack/rack-intro";

const RackExperience = dynamic(() => import("@/components/rack/rack-experience"), { ssr: false });

class ViewerBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function RackViewer({ fallback }: { fallback: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const intro = useContext(RackIntroContext);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    let frame = 0;
    // Let the gate release warmup before requesting Three.js.
    const launch = () => {
      frame = requestAnimationFrame(() => {
        try {
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("webgl2");
          setSupported(!!context);
          context?.getExtension("WEBGL_lose_context")?.loseContext();
        } catch { setSupported(false); }
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      launch();
    }, { rootMargin: "300px" });
    const approach = () => { if (stage.current) observer.observe(stage.current); };
    const remove = intro?.whenWarmupAllowed(approach);
    if (!intro) approach();
    return () => { remove?.(); observer.disconnect(); cancelAnimationFrame(frame); };
  }, [intro]);

  const fallbackClass = `rack-fallback ${RACK_STAGE_SIZE} [&>figure]:flex [&>figure]:h-full [&>figure]:flex-col [&_svg]:min-h-0 [&_svg]:flex-1`;
  const unavailable = <div className={`relative mx-auto w-full ${RACK_STAGE_SIZE}`}>
    <div className={fallbackClass}>{fallback}</div>
    <p className="absolute top-full mt-3 text-xs text-hero-ink/70">Interactive view unavailable. Static rack shown.</p>
  </div>;
  if (supported === false || lost) return unavailable;

  return (
    <ViewerBoundary fallback={unavailable}>
      <div ref={stage} className={`relative mx-auto w-full ${RACK_STAGE_SIZE}`} aria-busy={!ready} data-rack-loading={!ready ? "true" : "false"}>
        {!ready && <div><div className={fallbackClass}>{fallback}</div><p role="status" className="absolute top-full mt-3 font-mono text-[10px]">Loading interactive rack…</p></div>}
        {supported && (
          <div className={ready ? "absolute inset-0" : "absolute inset-0 invisible"}>
            <RackExperience onReady={() => setReady(true)} onUnavailable={() => setLost(true)} />
          </div>
        )}
      </div>
    </ViewerBoundary>
  );
}
