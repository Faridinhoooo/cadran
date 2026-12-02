"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const KEY = "pickjust-theme";

/** Thème affiché : choix enregistré (posé sur <html> avant l'affichage), sinon réglage du système. */
function current(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Bouton soleil / lune de l'en-tête : bascule entre thème clair et thème sombre. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(current());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setTheme(current());
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const next: Theme = current() === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* stockage indisponible : le choix vaut pour cette page seulement */
    }
    setTheme(next);
    window.setTimeout(() => root.classList.remove("theme-switching"), 300);
  }

  const dark = theme === "dark";
  const label = dark ? "Passer au thème clair" : "Passer au thème sombre";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="shrink-0 grid place-items-center w-8 h-8 sm:w-10 sm:h-10 rounded-full text-muted hover:text-text hover:bg-panel transition-colors"
    >
      {/* Avant l'hydratation, le CSS choisit l'icône selon le thème réellement affiché. */}
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={theme === null ? "theme-icon-sun" : dark ? "" : "hidden"}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={theme === null ? "theme-icon-moon" : dark ? "hidden" : ""}>
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  );
}

/** Script posé dans <head> : applique le choix enregistré avant le premier affichage (pas de flash blanc). */
export const themeInitScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
