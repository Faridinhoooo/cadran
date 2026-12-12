"use client";

/** Ouvre le panneau avant de défiler vers celui-ci ou une section à l'intérieur. */
export function MoreSpecsButton({ target, children, className = "btn btn-ghost min-h-[44px] text-sm" }: { target: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={`#${target}`}
      className={className}
      onClick={(e) => {
        const d = document.getElementById(target);
        if (!d) return;
        e.preventDefault();
        const panel = d.closest("details");
        if (panel) panel.open = true;
        d.focus({ preventScroll: true });
        d.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        history.replaceState(history.state, "", `#${target}`);
      }}
    >
      {children}
    </a>
  );
}
