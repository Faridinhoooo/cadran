"use client";
// Partage de la page en cours : feuille de partage du téléphone si elle existe, sinon copie du lien.
import { useState } from "react";

export function ShareButton({ title, text, label = "Partager", className = "" }: { title: string; text?: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn btn-ghost min-h-[44px] text-sm ${className}`}
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) {
            await navigator.share({ title, text, url });
            return;
          }
        } catch {
          return; // partage annulé
        }
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 2500);
        } catch {
          window.prompt("Copie ce lien :", url);
        }
      }}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden className="mr-1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><path d="M16 6l-4-4-4 4" /><path d="M12 2v13" />
      </svg>
      <span aria-live="polite">{done ? "Lien copié" : label}</span>
    </button>
  );
}
