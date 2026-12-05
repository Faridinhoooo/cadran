"use client";

/**
 * Lien vers une section de la fiche : ouvre le bloc repliable visé s'il est fermé, puis fait défiler jusqu'à la
 * section, ou jusqu'à la ligne de caractéristique demandée (data-spec), mise en évidence un court instant.
 */
export function JumpTo({ target, row, className, children, label }: { target: string; row?: string; className?: string; children: React.ReactNode; label?: string }) {
  return (
    <a
      href={`#${target}`}
      aria-label={label}
      className={className}
      onClick={(e) => {
        const el = document.getElementById(target);
        if (!el) return;
        e.preventDefault();
        const details = el instanceof HTMLDetailsElement ? el : el.closest("details");
        if (details) details.open = true;
        const line = row ? el.querySelector<HTMLElement>(`[data-spec="${CSS.escape(row)}"]`) : null;
        const smooth = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
        (line ?? el).scrollIntoView({ behavior: smooth, block: line ? "center" : "start" });
        if (line) {
          line.classList.add("ring-2", "ring-red/60");
          setTimeout(() => line.classList.remove("ring-2", "ring-red/60"), 1800);
        }
        history.replaceState(null, "", `#${target}`);
      }}
    >
      {children}
    </a>
  );
}
