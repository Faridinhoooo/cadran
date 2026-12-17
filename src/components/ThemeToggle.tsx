"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";
import { KEY } from "@/lib/theme";

/** Thème affiché : choix enregistré (posé sur <html> avant l'affichage), sinon thème sombre. */
function current(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return "dark";
}

/** Bouton soleil / lune de l'en-tête : bascule entre thème clair et thème sombre. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  // Le thème ne suit pas le réglage du système (sombre par défaut) : aucune écoute de matchMedia, dont
  // addEventListener manque dans les anciennes WebView et ferait échouer le composant.
  useEffect(() => {
    setTheme(current());
  }, []);

  function toggle() {
    const next: Theme = current() === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",next === "light" ? "#fafafa" : "#060810");
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* stockage indisponible : le choix vaut pour cette page seulement */
    }
    // Recalcule les styles tant que les transitions sont coupées, puis les rétablit : bascule immédiate.
    void getComputedStyle(root).color;
    root.classList.remove("theme-switching");
    setTheme(next);
  }

  const dark = theme !== "light";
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
