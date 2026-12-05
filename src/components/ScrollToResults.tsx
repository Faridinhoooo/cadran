"use client";

import { useEffect, useRef } from "react";

/**
 * Catalogue : les liens du menu (marques, gammes) gardent la position de défilement (scroll={false}).
 * Quand la sélection change et que l'on était descendu plus bas que le début des résultats, on remonte
 * seulement jusqu'au début des résultats — pas en haut de la page — pour garder le menu sous les yeux.
 */
export function ScrollToResults({ selection }: { selection: string }) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = document.getElementById("resultats");
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 88;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  }, [selection]);
  return null;
}
