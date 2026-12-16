import Image from "next/image";
import { memo, useId, type CSSProperties } from "react";
import { techColors, type Technology } from "@/data/technologies";

type HexagonTileProps = {
  technology: Technology;
  index: number;
  active: boolean;
  hoverOnly: boolean;
  style?: CSSProperties;
};

export const HexagonTile = memo(function HexagonTile({
  technology, index, active, hoverOnly, style,
}: HexagonTileProps) {
  const tooltipId = useId();
  const { name, logo, category, description } = technology;

  return <li className="honeycomb-cell" data-tile-index={index} data-active={active || undefined}
    data-hover-only={hoverOnly || undefined}
    style={{ ...style, "--tile-accent": techColors[name] } as CSSProperties}>
    <button type="button" className="honeycomb-button" aria-describedby={tooltipId}>
      <span className="honeycomb-hit" aria-hidden="true" />
      <span className="honeycomb-assembly">
        <span className="honeycomb-shadow" aria-hidden="true" />
        <span className="honeycomb-shadow honeycomb-shadow--raised" aria-hidden="true" />
        <span className="honeycomb-tile">
          <span className="honeycomb-face">
            <svg className="honeycomb-outline" viewBox="0 0 86.60254 100" preserveAspectRatio="none" aria-hidden="true">
              <polygon points="43.30127,0.92376 85.80254,25.46188 85.80254,74.53812 43.30127,99.07624 0.8,74.53812 0.8,25.46188"
                vectorEffect="non-scaling-stroke" />
              <path d="M2.4 41V26.4L43.30127 2.77 84.20254 26.4V41" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="honeycomb-content">
              <span className="honeycomb-logo" data-invert-in-dark={name === "GitHub" || name === "Next.js" || undefined} aria-hidden="true">
                <Image className="honeycomb-logo-neutral" src={`/tech/${logo}`} alt="" fill sizes="30px" unoptimized />
                <Image className="honeycomb-logo-color" src={`/tech/${logo}`} alt="" fill sizes="30px" unoptimized />
              </span>
              <span className="honeycomb-name">{name}</span>
            </span>
          </span>
        </span>
      </span>
    </button>
    <div id={tooltipId} className="honeycomb-tooltip" role="tooltip" hidden={!active}>
      <strong aria-hidden="true">{name}</strong>
      <span>{category}</span>
      <p>{description}</p>
    </div>
  </li>;
});
