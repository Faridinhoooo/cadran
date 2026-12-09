/**
 * Radar comparatif : chaque axe place le modèle parmi les smartphones du catalogue (0 = le plus faible, 100 = le meilleur).
 * Seuls les axes renseignés pour tous les modèles comparés sont tracés : une valeur inconnue n'est jamais ramenée à zéro.
 */
export interface RadarAxis { label: string; values: number[]; details: string[] }

export function Radar({ axes, names, colors }: { axes: RadarAxis[]; names: string[]; colors: string[] }) {
  const n = axes.length;
  const S = 400, C = S / 2, R = 128;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
  };
  const ring = (f: number) => axes.map((_, i) => pt(i, R * f).join(",")).join(" ");
  return (
    <figure className="grid gap-4 justify-items-center">
      <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[460px] h-auto overflow-visible" role="img"
        aria-label={`Radar : ${axes.map((a) => `${a.label} ${a.values.map((v, k) => `${names[k]} ${Math.round(v)}`).join(", ")}`).join(" ; ")}`}>
        {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="var(--line)" strokeWidth="1" />)}
        {axes.map((_, i) => { const [x, y] = pt(i, R); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="var(--line)" strokeWidth="1" />; })}
        {names.map((_, k) => {
          const pts = axes.map((a, i) => pt(i, R * Math.max(0.04, a.values[k] / 100)).join(",")).join(" ");
          return (
            <g key={k}>
              <polygon points={pts} fill={colors[k]} fillOpacity="0.14" stroke={colors[k]} strokeWidth="2.5" strokeLinejoin="round" />
              {axes.map((a, i) => { const [x, y] = pt(i, R * Math.max(0.04, a.values[k] / 100)); return <circle key={i} cx={x} cy={y} r="3.5" fill={colors[k]} />; })}
            </g>
          );
        })}
        {axes.map((a, i) => {
          const [x, y] = pt(i, R + 34);
          const w = a.label.length * 7.4 + 22;
          return (
            <g key={a.label}>
              <rect x={x - w / 2} y={y - 14} width={w} height="28" rx="14" fill="var(--panel)" stroke="var(--line)" />
              <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">{a.label}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-semibold">
        {names.map((nm, k) => (
          <span key={nm} className="inline-flex items-center gap-2"><span className="w-5 h-1 rounded-full" style={{ background: colors[k] }} />{nm}</span>
        ))}
      </figcaption>
    </figure>
  );
}
