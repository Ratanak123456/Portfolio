const springGreen = "#6db33f";
const dockerBlue = "#2496ed";

export const techColors = {
  Linux: "#e7ab26",
  Bash: "#4eaa25",
  "AWS EC2": "#ed7100",
  "Google Cloud": "#4285f4",
  Terraform: "#7b42bc",
  Ansible: "#ee0000",
  Vagrant: "#1868f2",
  VirtualBox: "#2286ba",
  Nginx: "#009639",
  HAProxy: "#2da6d5",
  Keepalived: "#5f9d56",
  systemd: "light-dark(#424856, #a7b0ba)",
  Git: "#f05032",
  GitHub: "light-dark(#24292f, #c9d1d9)",
  Jenkins: "#d33833",
  SonarQube: "#4e9bcd",
  Docker: dockerBlue,
  "Docker Compose": dockerBlue,
  "Docker Hub": dockerBlue,
  "Nexus Repository": "#287e55",
  Kubernetes: "#326ce5",
  K3s: "#ffc61c",
  NFS: "#398497",
  Java: "#e76f00",
  "Spring Boot": springGreen,
  "Spring Security": springGreen,
  "Spring Data JPA": springGreen,
  JWT: "#b760df",
  Gradle: "#178479",
  TypeScript: "#3178c6",
  React: "#61dafb",
  "Next.js": "light-dark(#171717, #fafafa)",
  Vite: "#7973ec",
  "Tailwind CSS": "#06b6d4",
  HTML5: "#e34f26",
  CSS3: "#1572b6",
  PostgreSQL: "#336791",
  SQL: "light-dark(#52657a, #93a9bf)",
  ESP32: "#e7352c",
  Arduino: "#00878f",
  MQTT: "#8b52ae",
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
      { name: "Linux", logo: "linux.svg", description: "Operating system for servers, containers, and homelab hosts." },
      { name: "Bash", logo: "bash.svg", description: "Shell scripting for system administration and automation." },
      { name: "AWS EC2", logo: "amazon-ec2.svg", description: "Virtual machines for running workloads on AWS." },
      { name: "Google Cloud", logo: "googlecloud.svg", description: "Cloud platform for compute, storage, and managed services." },
      { name: "Terraform", logo: "terraform.svg", description: "Declarative infrastructure provisioning with versioned configuration." },
      { name: "Ansible", logo: "ansible.svg", description: "Agentless automation for configuring systems and deploying apps." },
      { name: "Vagrant", logo: "vagrant.svg", description: "Reproducible virtual machine environments for development and labs." },
      { name: "VirtualBox", logo: "virtualbox.svg", description: "Desktop hypervisor for running isolated virtual machines." },
      { name: "Nginx", logo: "nginx.svg", description: "Web server and reverse proxy for serving and routing traffic." },
      { name: "HAProxy", logo: "haproxy.svg", description: "Load balancer and proxy for TCP and HTTP services." },
      { name: "Keepalived", logo: "keepalived.png", description: "Virtual IP failover for highly available services." },
      { name: "systemd", logo: "systemd.svg", description: "Linux service supervision and system startup." },
    ],
  },
  {
    category: "DevOps & Container Orchestration",
    technologies: [
      { name: "Git", logo: "git.svg", description: "Distributed version control for source code and configuration." },
      { name: "GitHub", logo: "github.svg", description: "Repository hosting and collaboration through pull requests." },
      { name: "Jenkins", logo: "jenkins.svg", description: "Automation server for continuous integration and delivery pipelines." },
      { name: "SonarQube", logo: "sonarqube.svg", description: "Static analysis and quality gates for code changes." },
      { name: "Docker", logo: "docker.svg", description: "Build and run applications and their dependencies in containers." },
      { name: "Docker Compose", logo: "docker-compose.png", description: "Define and run multi-container applications from one configuration." },
      { name: "Docker Hub", logo: "docker.svg", description: "Container image registry for publishing and pulling images." },
      { name: "Nexus Repository", logo: "nexus.svg", description: "Artifact repository for hosting and proxying build dependencies." },
      { name: "Kubernetes", logo: "kubernetes.svg", description: "Container orchestration for deploying and operating workloads. Currently learning." },
      { name: "K3s", logo: "k3s.svg", description: "Lightweight Kubernetes distribution for edge and homelab clusters." },
      { name: "NFS", logo: "nfs.svg", description: "Network File System protocol for mounting shared directories." },
    ],
  },
  {
    category: "Backend Development",
    technologies: [
      { name: "Java", logo: "java.svg", description: "JVM language for building backend services and APIs." },
      { name: "Spring Boot", logo: "springboot.svg", description: "Spring framework for building standalone applications and REST APIs." },
      { name: "Spring Security", logo: "springsecurity.svg", description: "Authentication and authorization for Spring applications." },
      { name: "Spring Data JPA", logo: "spring-data.svg", description: "Spring repositories and data access for JPA entities." },
      { name: "JWT", logo: "jwt.svg", description: "JSON Web Token format for exchanging claims between systems." },
      { name: "Gradle", logo: "gradle.svg", description: "Build automation and dependency management for JVM projects." },
    ],
  },
  {
    category: "Frontend Development",
    technologies: [
      { name: "TypeScript", logo: "typescript.svg", description: "JavaScript with static types for maintainable applications." },
      { name: "React", logo: "react.svg", description: "Component library for interactive user interfaces." },
      { name: "Next.js", logo: "nextjs.svg", description: "React framework for routing, rendering, and server functionality." },
      { name: "Vite", logo: "vite.svg", description: "Development server and build tool for frontend projects." },
      { name: "Tailwind CSS", logo: "tailwindcss.svg", description: "Utility classes for composing responsive interfaces." },
      { name: "HTML5", logo: "html5.svg", description: "Semantic markup for structuring web pages and applications." },
      { name: "CSS3", logo: "css3.svg", description: "Web styling for responsive layouts, typography, and motion." },
    ],
  },
  {
    category: "Databases",
    technologies: [
      { name: "PostgreSQL", logo: "postgresql.svg", description: "Relational database for transactional application data." },
      { name: "SQL", logo: "database.svg", description: "Language for querying, modeling, and updating relational data." },
    ],
  },
  {
    category: "IoT & Prototyping",
    technologies: [
      { name: "ESP32", logo: "espressif.svg", description: "Wi-Fi and Bluetooth microcontrollers for connected prototypes." },
      { name: "Arduino", logo: "arduino.svg", description: "Microcontroller platform for prototyping with sensors and actuators." },
      { name: "MQTT", logo: "mqtt.svg", description: "Lightweight publish/subscribe messaging for connected devices." },
      { name: "Python", logo: "python.svg", description: "Language for scripting, automation, and fast prototyping." },
    ],
  },
];

export const technologies: Technology[] = groups.flatMap(({ category, technologies }) =>
  technologies.map(technology => ({ ...technology, category })),
);
