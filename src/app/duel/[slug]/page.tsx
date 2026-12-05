// Duel « X vs Y » : une page indexable par paire de modèles (adresse canonique dans l'ordre alphabétique),
// avec un résumé factuel en tête puis le tableau du comparateur.
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CompareView } from "@/components/CompareView";
import { duelSlug, parseDuel } from "@/lib/insights";
import { altPool } from "@/lib/alt-pool";
import { getModel, displaySupportFor } from "@/lib/queries";
import { securityDeadline } from "@/lib/support";
import { euros } from "@/lib/format";
import { le } from "@/lib/explain";

/** « L'iPhone 17e », « Le Pixel 10 » en début de phrase. */
const Le = (name: string) => { const s = le(name); return s.charAt(0).toUpperCase() + s.slice(1); };

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

function load(slug: string) {
  const ids = parseDuel(slug);
  if (!ids) return null;
  const [a, b] = ids.map((id) => getModel(id));
  return a && b ? { a, b } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const d = load(slug);
  if (!d) return { title: "Duel introuvable", robots: { index: false } };
  return {
    title: `${d.a.name} ou ${d.b.name} : lequel choisir ?`,
    description: `${d.a.name} contre ${d.b.name} : prix relevés en France, puce, écran, batterie, photo et durée des mises à jour, avec la source de chaque valeur.`,
    alternates: { canonical: `/duel/${duelSlug(d.a.id, d.b.id)}` },
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const dec = (v: number) => String(v).replace(".", ",");

export default async function Page({ params }: Params) {
  const { slug } = await params;
  const d = load(slug);
  if (!d) notFound();
  const canonical = duelSlug(d.a.id, d.b.id);
  if (canonical !== slug) permanentRedirect(`/duel/${canonical}`);

  const today = new Date();
  const pool = altPool();
  const [pa, pb] = [d.a, d.b].map((m) => pool.find((x) => x.id === m.id)!);
  const facts: string[] = [];
  if (pa?.price != null && pb?.price != null && Math.abs(pa.price - pb.price) >= 1) {
    const [lo, hi] = pa.price < pb.price ? [pa, pb] : [pb, pa];
    facts.push(`Prix : ${Le(lo.name)} est ${euros(Math.round(hi.price! - lo.price!))} moins cher au plus bas relevé (dès ${euros(lo.price!)} contre ${euros(hi.price!)}).`);
  }
  const ca = num(pa?.specs.chip_score), cb = num(pb?.specs.chip_score);
  if (ca !== null && cb !== null)
    facts.push(ca === cb ? `Puissance : puces de même niveau (indice PickJust ${ca}/100).`
      : `Puissance : avantage ${ca > cb ? pa.name : pb.name} (indice PickJust ${Math.max(ca, cb)} contre ${Math.min(ca, cb)}).`);
  const ga = num(pa?.specs.chip_gaming), gb = num(pb?.specs.chip_gaming);
  if (ga !== null && gb !== null && Math.abs(ga - gb) >= 5)
    facts.push(`Jeux 3D : avantage ${ga > gb ? pa.name : pb.name} (indice jeux ${Math.max(ga, gb)} contre ${Math.min(ga, gb)}, partie graphique mesurée).`);
  const ba = num(pa?.specs.battery_mah), bb = num(pb?.specs.battery_mah);
  if (ba !== null && bb !== null && Math.abs(ba - bb) >= 0.05 * Math.min(ba, bb))
    facts.push(`Batterie annoncée : ${ba > bb ? pa.name : pb.name} (${Math.max(ba, bb).toLocaleString("fr-FR")} mAh contre ${Math.min(ba, bb).toLocaleString("fr-FR")}), une capacité, pas une mesure d'autonomie.`);
  const sa = num(pa?.specs.screen_in), sb = num(pb?.specs.screen_in);
  if (sa !== null && sb !== null && sa !== sb) facts.push(`Format : ${Le(sa < sb ? pa.name : pb.name)} est le plus compact (${dec(Math.min(sa, sb))}″ contre ${dec(Math.max(sa, sb))}″).`);
  const [da, db] = [d.a, d.b].map((m) => securityDeadline(displaySupportFor(m.id), today));
  if (da.monthsLeft !== null && db.monthsLeft !== null && Math.abs(da.monthsLeft - db.monthsLeft) >= 6) {
    const [win, w] = da.monthsLeft > db.monthsLeft ? [d.a, da] : [d.b, db];
    facts.push(`Mises à jour : ${Le(win.name)} est suivi plus longtemps (correctifs ${w.precision === "mois" ? "jusqu'en" : "jusqu'au"} ${w.dateLabel}).`);
  }

  return (
    <CompareView
      sp={{ ids: `${d.a.id},${d.b.id}` }}
      heading={`${d.a.name} ou ${d.b.name} ?`}
      intro={facts.length > 0 && (
        <section aria-label="Le duel en bref" className="mt-4 bg-panel rounded-3xl p-5 max-w-3xl">
          <p className="text-[11px] uppercase tracking-wider text-muted font-bold">Le duel en bref</p>
          <ul className="mt-2 space-y-1.5 text-sm">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="text-xs text-muted mt-3">Données sourcées de chaque fiche, détaillées dans le tableau ci-dessous.</p>
        </section>
      )}
    />
  );
}
