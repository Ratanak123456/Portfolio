const springGreen = "#6db33f";
const dockerBlue = "#2496ed";

export const techColors = {
  Bash: "#4eaa25",
  Terraform: "#7b42bc",
  Ansible: "#ee0000",
  Vagrant: "#1868f2",
  Nginx: "#009639",
  Git: "#f05032",
  Jenkins: "#d33833",
  SonarQube: "#4e9bcd",
  Docker: dockerBlue,
  "Nexus Repository": "#287e55",
  Kubernetes: "#326ce5",
  Java: "#e76f00",
  "Spring Boot": springGreen,
  TypeScript: "#3178c6",
  React: "#61dafb",
  "Next.js": "light-dark(#171717, #fafafa)",
  "Tailwind CSS": "#06b6d4",
  HTML5: "#e34f26",
  CSS3: "#1572b6",
  PostgreSQL: "#336791",
  Arduino: "#00878f",
  Python: "#3776ab",
} as const;

type TechnologyDetails = {
  name: keyof typeof techColors;
  logo: string;
  description: string;
};

export type Technology = TechnologyDetails & { category: string };

const groups: { category: string; technologies: TechnologyDetails[] }[] = [
  {
    category: "Infrastructure & Cloud",
    technologies: [
      { name: "Bash", logo: "bash.svg", description: "Shell scripting for system administration and automation." },
      { name: "Terraform", logo: "terraform.svg", description: "Declarative infrastructure provisioning with versioned configuration." },
      { name: "Ansible", logo: "ansible.svg", description: "Agentless automation for configuring systems and deploying apps." },
      { name: "Vagrant", logo: "vagrant.svg", description: "Reproducible virtual machine environments for development and labs." },
      { name: "Nginx", logo: "nginx.svg", description: "Web server and reverse proxy for serving and routing traffic." },
    ],
  },
  {
    category: "DevOps & Container Orchestration",
    technologies: [
      { name: "Git", logo: "git.svg", description: "Distributed version control for source code and configuration." },
      { name: "Jenkins", logo: "jenkins.svg", description: "Automation server for continuous integration and delivery pipelines." },
      { name: "SonarQube", logo: "sonarqube.svg", description: "Static analysis and quality gates for code changes." },
      { name: "Docker", logo: "docker.svg", description: "Build and run applications and their dependencies in containers." },
      { name: "Nexus Repository", logo: "nexus.svg", description: "Artifact repository for hosting and proxying build dependencies." },
      { name: "Kubernetes", logo: "kubernetes.svg", description: "Container orchestration for deploying and operating workloads. Currently learning." },
    ],
  },
  {
    category: "Backend Development",
    technologies: [
      { name: "Java", logo: "java.svg", description: "JVM language for building backend services and APIs." },
      { name: "Spring Boot", logo: "springboot.svg", description: "Spring framework for building standalone applications and REST APIs." },
    ],
  },
  {
    category: "Frontend Development",
    technologies: [
      { name: "TypeScript", logo: "typescript.svg", description: "JavaScript with static types for maintainable applications." },
      { name: "React", logo: "react.svg", description: "Component library for interactive user interfaces." },
      { name: "Next.js", logo: "nextjs.svg", description: "React framework for routing, rendering, and server functionality." },
      { name: "Tailwind CSS", logo: "tailwindcss.svg", description: "Utility classes for composing responsive interfaces." },
      { name: "HTML5", logo: "html5.svg", description: "Semantic markup for structuring web pages and applications." },
      { name: "CSS3", logo: "css3.svg", description: "Web styling for responsive layouts, typography, and motion." },
    ],
  },
  {
    category: "Databases",
    technologies: [
      { name: "PostgreSQL", logo: "postgresql.svg", description: "Relational database for transactional application data." },
    ],
  },
  {
    category: "IoT & Prototyping",
    technologies: [
      { name: "Arduino", logo: "arduino.svg", description: "Microcontroller platform for prototyping with sensors and actuators." },
      { name: "Python", logo: "python.svg", description: "Language for scripting, automation, and fast prototyping." },
    ],
  },
];

export const technologies: Technology[] = groups.flatMap(({ category, technologies }) =>
  technologies.map(technology => ({ ...technology, category })),
);
