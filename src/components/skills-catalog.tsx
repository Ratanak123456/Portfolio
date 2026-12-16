import { technologies } from "@/data/technologies";
import { HoneycombGrid } from "./honeycomb-grid";

export function SkillsCatalog() {
  return <div className="about-tech mx-auto max-w-7xl px-4 sm:px-10" role="region" aria-labelledby="tech-stack-heading">
    <div className="about-tech-header" data-scroll-entry>
      <h3 id="tech-stack-heading" className="font-display font-[750] tracking-[-.045em]">SKILLS</h3>
      <p className="about-tech-eyebrow font-technical">WHAT I WORK WITH /<br />IN PROJECTS AND LABS</p>
    </div>
    <HoneycombGrid technologies={technologies} />
  </div>;
}
