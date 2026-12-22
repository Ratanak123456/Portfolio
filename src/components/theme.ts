const key = "portfolio:theme";
const query = "(prefers-color-scheme: dark)";

// The same key and system query are used before the first paint and after hydration.
export const themeBootstrap = `(() => {
  let choice;
  try { choice = localStorage.getItem("${key}"); } catch {}
  document.documentElement.dataset.theme = choice === "dark" || choice === "light"
    ? choice : matchMedia("${query}").matches ? "dark" : "light";
})();`;

export function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

export function subscribeTheme(notify: () => void) {
  window.addEventListener("portfolio-theme", notify);
  return () => window.removeEventListener("portfolio-theme", notify);
}

function apply(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  window.dispatchEvent(new Event("portfolio-theme"));
}

let manual = false;
export function followSystem() {
  const system = matchMedia(query);
  function sync() {
    let value;
    try { value = localStorage.getItem(key); } catch { if (manual) return; }
    manual = value === "dark" || value === "light";
    apply(manual ? value === "dark" : system.matches);
  }
  const change = () => { if (!manual) apply(system.matches); };
  const storage = (event: StorageEvent) => { if (event.key === key || !event.key) sync(); };
  sync();
  system.addEventListener("change", change);
  window.addEventListener("storage", storage);
  return () => {
    system.removeEventListener("change", change);
    window.removeEventListener("storage", storage);
  };
}

export function setDark(dark: boolean) {
  manual = true;
  try { localStorage.setItem(key, dark ? "dark" : "light"); } catch { /* Session only. */ }
  apply(dark);
}
