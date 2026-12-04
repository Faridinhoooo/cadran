// Nouvelle identité PICKJUST (validée) : nom métallique, liseré tricolore, slogan « LE JUSTE CHOIX ».
// Les teintes suivent le thème via des variables CSS (anthracite en clair, argent en sombre).
// viewBox recadré sur le dessin des références (340 × 145), proportions internes inchangées.

/** Logo PICKJUST. `tagline` affiche le slogan (masqué en en-tête, où il serait illisible). */
export function Wordmark({ id, tagline = true, className = "" }: { id: string; tagline?: boolean; className?: string }) {
  const g = `pj-metal-${id}`;
  return (
    <svg
      viewBox={tagline ? "28 24 284 90" : "28 24 284 64"}
      className={`block w-auto ${className}`}
      role="img"
      aria-label={tagline ? "PICKJUST — Le juste choix" : "PICKJUST"}
    >
      <defs>
        <linearGradient id={g} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: "var(--logo-a, #525861)" }} />
          <stop offset="50%" style={{ stopColor: "var(--logo-b, #272B30)" }} />
          <stop offset="100%" style={{ stopColor: "var(--logo-c, #090909)" }} />
        </linearGradient>
      </defs>
      <text x="170" y="65" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="47" fontWeight="800" letterSpacing="-0.6" fill={`url(#${g})`}>
        PICKJUST
      </text>
      <rect x="137" y="82" width="22" height="3" fill="#2455AD" />
      <rect x="159" y="82" width="22" height="3" fill="#FFFFFF" style={{ stroke: "var(--logo-white-edge, #DDDDDD)" }} strokeWidth=".5" />
      <rect x="181" y="82" width="22" height="3" fill="#ED2939" />
      {tagline && (
        <text x="170" y="107" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="10" letterSpacing="4" style={{ fill: "var(--logo-tag, #525252)" }}>
          LE JUSTE CHOIX
        </text>
      )}
    </svg>
  );
}
