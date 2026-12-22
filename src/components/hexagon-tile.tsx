import Image from "next/image";
import { memo, useId, type CSSProperties } from "react";
import { techColors, type Technology } from "@/data/technologies";

// pathLength normalizes the six equal edges to 100 units each.
export const perimeter = 6 * 100;
const layers = 20;
const trail = Array.from({ length: layers }, (_, i) => {
  const length = perimeter * .45 * (1 - i / layers);
  // Compensate for the opacity already accumulated by longer strokes.
  return { length, opacity: 1 / (layers - i + 1) };
});

type HexagonTileProps = {
  technology: Technology;
  index: number;
  active: boolean;
  hovered: boolean;
  hoverOnly: boolean;
  style?: CSSProperties;
};

export const HexagonTile = memo(function HexagonTile({
  technology, index, active, hovered, hoverOnly, style,
}: HexagonTileProps) {
  const outlineId = useId();
  const tooltipId = useId();
  const { name, logo, category, description } = technology;

  return <li className="honeycomb-cell" data-tile-index={index} data-active={active || undefined}
    data-hovered={hovered || undefined} data-hover-only={hoverOnly || undefined}
    style={{ ...style, "--tile-accent": techColors[name] } as CSSProperties}>
    <button type="button" className="honeycomb-button" aria-describedby={tooltipId}>
      <span className="honeycomb-hit" aria-hidden="true" />
      <span className="honeycomb-assembly">
        <svg className="honeycomb-outline" viewBox="0 0 86.60254 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon id={outlineId} points="43.30127,0.92376 85.80254,25.46188 85.80254,74.53812 43.30127,99.07624 0.8,74.53812 0.8,25.46188"
            pathLength={perimeter} />
          <g className="honeycomb-light">
            <g className="honeycomb-signal">
              <g className="honeycomb-streak">
                {trail.map(({ length, opacity }) =>
                  <use key={length} href={`#${outlineId}`} strokeOpacity={opacity}
                    strokeDasharray={`${length} ${perimeter - length}`} />)}
              </g>
              <use href={`#${outlineId}`} className="honeycomb-transfer" strokeDasharray="5 595" />
            </g>
          </g>
        </svg>
        <span className="honeycomb-content">
          <span className="honeycomb-logo" data-invert-in-dark={name === "Next.js" || undefined} aria-hidden="true">
            <Image className="honeycomb-logo-neutral" src={`/tech/${logo}`} alt="" fill sizes="30px" unoptimized />
            <Image className="honeycomb-logo-color" src={`/tech/${logo}`} alt="" fill sizes="30px" unoptimized />
          </span>
          <span className="honeycomb-name">{name}</span>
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
