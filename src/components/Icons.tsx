/**
 * Petites icônes au trait, dessinées pour le site, à la place des symboles tapés au clavier (→ ← ↗ ✓ ✕).
 * Elles prennent la taille et la couleur du texte autour (1em, currentColor) et restent décoratives (aria-hidden).
 */
type P = { className?: string };

function Svg({ d, className }: P & { d: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"
      strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={`pj-ico${className ? ` ${className}` : ""}`}>
      <path d={d} />
    </svg>
  );
}

/** Aller vers : chevron fin, comme les liens « En savoir plus › » d'Apple. */
export const IconNext = (p: P) => <Svg d="M9.5 5.5 16 12l-6.5 6.5" {...p} />;
/** Revenir en arrière. */
export const IconBack = (p: P) => <Svg d="M14.5 5.5 8 12l6.5 6.5" {...p} />;
/** Lien qui s'ouvre sur un autre site. */
export const IconExternal = (p: P) => <Svg d="M8 16 16 8M9.5 8H16v6.5" {...p} />;
export const IconCheck = (p: P) => <Svg d="m5.5 12.5 4 4 9-9.5" {...p} />;
export const IconCross = (p: P) => <Svg d="M7 7l10 10M17 7 7 17" {...p} />;
/** Ajouter : croix « + » dessinée, centrée exactement dans un rond (le caractère « + » ne l'est pas). */
export const IconPlus = (p: P) => <Svg d="M12 6v12M6 12h12" {...p} />;
/** Déplier : chevron vers le bas (tourne d'un demi-tour quand le bloc est ouvert). */
export const IconDown = (p: P) => <Svg d="M5.5 9.5 12 16l6.5-6.5" {...p} />;
