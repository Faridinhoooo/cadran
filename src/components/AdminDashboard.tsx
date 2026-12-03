"use client";

// Tableau de bord éditorial (administration locale). Filtres et tri dans le navigateur ; les décisions passent par
// /api/admin/validation, inaccessible en ligne.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BUDGETS, CATEGORY_LABEL, COMMERCIAL_LABEL, NATURE_LABEL, remainingFixes,
  type Category, type Evaluation, type Nature, type Status,
} from "@/lib/validation";

export interface AdminItem {
  id: string; name: string; brand: string; release_date: string | null; publicNow: boolean; auditDecision: string | null;
  configs: string[]; evaluation: Evaluation; budget: string;
  sources: { what: string; name: string; url: string | null }[];
  photos: { url: string; source_url: string; provider: string; verdict: "ok" | "incorrecte" | null }[];
  validated_at: string | null;
}

const STATUS_STYLE: Record<Status, string> = {
  PUBLISHED: "bg-green-600/15 text-green-700 dark:text-green-400",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  REVIEW: "bg-red-soft text-red",
  REJECTED: "bg-text/10 text-muted",
};
const select = "h-10 rounded-xl bg-panel border border-line px-3 text-sm";

export function AdminDashboard({ items }: { items: AdminItem[] }) {
  const router = useRouter();
  const [brand, setBrand] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [motif, setMotif] = useState("");
  const [budget, setBudget] = useState("");
  const [scope, setScope] = useState("public");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const scoped = items.filter((i) => scope === "tous" || i.publicNow);
  const brands = [...new Set(items.map((i) => i.brand))].sort();
  const count = (f: (i: AdminItem) => boolean) => scoped.filter(f).length;
  const has = (i: AdminItem, c: Category, n?: Nature) => i.evaluation.issues.some((x) => x.category === c && (!n || x.nature === n));

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return scoped
      .filter((i) => (!brand || i.brand === brand) && (!status || i.evaluation.status === status) && (!budget || i.budget === budget)
        && (!t || i.name.toLowerCase().includes(t) || i.id.includes(t))
        && (!motif || (motif === "offre" ? i.evaluation.commercial === "aucune_offre" : i.evaluation.issues.some((x) => `${x.category}|${x.nature}` === motif || x.category === motif))))
      .sort((a, b) => remainingFixes(a.evaluation) - remainingFixes(b.evaluation) || (b.release_date ?? "").localeCompare(a.release_date ?? ""));
  }, [scoped, brand, q, status, motif, budget]);

  async function act(id: string, body: Record<string, string>) {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/validation", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...body }) });
      if (!r.ok) alert(`Échec : ${await r.text()}`);
      router.refresh();
    } finally { setBusy(false); }
  }

  const tiles: [string, number, () => void][] = [
    ["Publiés (validés)", count((i) => i.evaluation.status === "PUBLISHED"), () => setStatus("PUBLISHED")],
    ["En attente", count((i) => i.evaluation.status === "PENDING"), () => setStatus("PENDING")],
    ["À vérifier", count((i) => i.evaluation.status === "REVIEW"), () => setStatus("REVIEW")],
    ["Rejetés", count((i) => i.evaluation.status === "REJECTED"), () => setStatus("REJECTED")],
    ["Caractéristiques manquantes", count((i) => has(i, "specs", "manquant")), () => setMotif("specs|manquant")],
    ["Photos manquantes", count((i) => has(i, "photo", "manquant")), () => setMotif("photo|manquant")],
    ["Politique de MAJ non documentée", count((i) => has(i, "maj_os") || has(i, "securite")), () => setMotif("securite")],
    ["Sans offre commerciale", count((i) => i.evaluation.commercial === "aucune_offre"), () => setMotif("offre")],
  ];
  const motifs = Object.entries(CATEGORY_LABEL).flatMap(([c, label]) =>
    (Object.keys(NATURE_LABEL) as Nature[]).filter((n) => scoped.some((i) => has(i, c as Category, n))).map((n) => [`${c}|${n}`, `${label} — ${NATURE_LABEL[n]}`]));

  return (
    <div className="mt-8">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([label, n, onClick]) => (
          <button key={label} type="button" onClick={onClick} className="text-left rounded-2xl border border-line bg-panel p-4 hover:border-text/40">
            <span className="block text-2xl font-bold tabular-nums">{n}</span>
            <span className="block text-sm text-muted">{label}</span>
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-2 items-center">
        <select className={select} value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Périmètre">
          <option value="public">Fiches affichées aujourd&apos;hui</option>
          <option value="tous">Toute la base</option>
        </select>
        <input className={`${select} w-56`} placeholder="Modèle" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Modèle" />
        <select className={select} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Marque">
          <option value="">Toutes les marques</option>{brands.map((b) => <option key={b}>{b}</option>)}
        </select>
        <select className={select} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut">
          <option value="">Tous les statuts</option>{["PUBLISHED", "PENDING", "REVIEW", "REJECTED"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className={`${select} max-w-72`} value={motif} onChange={(e) => setMotif(e.target.value)} aria-label="Motif">
          <option value="">Tous les motifs</option>
          <option value="offre">Sans offre commerciale (non bloquant)</option>
          {Object.entries(CATEGORY_LABEL).map(([c, l]) => <option key={c} value={c}>{l} (tous)</option>)}
          {motifs.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className={select} value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Budget">
          <option value="">Tous les budgets</option>{[...BUDGETS.map((b) => b[0]), "Prix inconnu"].map((b) => <option key={b}>{b}</option>)}
        </select>
        <button type="button" className="text-sm text-muted hover:text-red" onClick={() => { setBrand(""); setQ(""); setStatus(""); setMotif(""); setBudget(""); }}>Réinitialiser</button>
        <span className="text-sm text-muted ml-auto">{list.length} fiche(s), les plus proches d&apos;une validation d&apos;abord</span>
      </div>

      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
        {list.map((i) => {
          const e = i.evaluation;
          const fixes = remainingFixes(e);
          const isOpen = open === i.id;
          return (
            <li key={i.id}>
              <button type="button" onClick={() => setOpen(isOpen ? null : i.id)} className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 hover:bg-panel">
                <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${STATUS_STYLE[e.status]}`}>{e.status}</span>
                <span className="font-semibold">{i.name}</span>
                <span className="text-sm text-muted">{i.brand}{i.release_date ? ` · ${i.release_date}` : ""}</span>
                <span className="text-sm text-muted ml-auto">{fixes ? `${fixes} correction(s)` : "prêt"} · {e.passed}/{e.total} conditions · {COMMERCIAL_LABEL[e.commercial]}{e.price ? ` ${e.price.amount} €${e.price.verified ? "" : " (obsolète)"}` : ""}</span>
              </button>
              {isOpen && (
                <div className="px-4 pb-5 grid gap-5 lg:grid-cols-2 text-sm">
                  <section>
                    <h3 className="font-semibold">Corrections nécessaires</h3>
                    {e.issues.length ? (
                      <ul className="mt-2 space-y-2">
                        {e.issues.map((x) => (
                          <li key={x.code + x.label}>
                            <span className="text-[11px] font-bold uppercase text-muted">{CATEGORY_LABEL[x.category]} · {NATURE_LABEL[x.nature]}</span>
                            <span className="block">{x.label}</span>
                            <span className="block text-muted">→ {x.fix}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="mt-2 text-muted">Aucune.</p>}
                    <p className="mt-3"><strong>Mises à jour système :</strong> {e.osPolicy}<br /><strong>Correctifs de sécurité :</strong> {e.securityPolicy}{e.monthsLeft !== null ? ` · ${e.monthsLeft} mois restants` : ""}</p>
                    <p className="mt-2"><strong>Variantes :</strong> {i.configs.join(" · ") || "aucune"}</p>
                    <p className="mt-2 text-muted">Décision actuelle du site : {i.auditDecision ?? "—"}{i.publicNow ? " (affichée)" : " (non affichée)"}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {i.validated_at ? (
                        <button type="button" disabled={busy} className="btn min-h-[40px] text-sm border border-line" onClick={() => act(i.id, { action: "annuler" })}>Annuler la validation ({i.validated_at})</button>
                      ) : (
                        <button type="button" disabled={busy || fixes > 0} title={fixes ? "Corriger d'abord les points bloquants" : undefined}
                          className="btn btn-primary min-h-[40px] text-sm disabled:opacity-40" onClick={() => act(i.id, { action: "valider" })}>Valider la publication</button>
                      )}
                      <a className="btn min-h-[40px] text-sm border border-line" href={`/telephone/${i.id}`} target="_blank" rel="noreferrer">Voir la fiche</a>
                    </div>
                  </section>
                  <section>
                    <h3 className="font-semibold">Sources enregistrées</h3>
                    <ul className="mt-2 space-y-1.5">
                      {i.sources.map((s, k) => (
                        <li key={k}><span className="text-muted">{s.what} — </span>{s.url ? <a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name}</li>
                      ))}
                    </ul>
                    <h3 className="font-semibold mt-4">Photos ({i.photos.length})</h3>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {i.photos.map((p) => (
                        <figure key={p.url} className="w-36">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt="" loading="lazy" className={`h-36 w-36 object-contain rounded-xl bg-white border ${p.verdict === "incorrecte" ? "border-red" : p.verdict === "ok" ? "border-green-600" : "border-line"}`} />
                          <figcaption className="text-xs text-muted mt-1"><a className="underline" href={p.source_url} target="_blank" rel="noreferrer">{p.provider}</a>{p.verdict ? ` · ${p.verdict}` : ""}</figcaption>
                          <div className="flex gap-1 mt-1">
                            <button type="button" disabled={busy} className="text-xs underline" onClick={() => act(i.id, { action: "photo", url: p.url, verdict: "ok" })}>Bon modèle</button>
                            <button type="button" disabled={busy} className="text-xs underline text-red" onClick={() => act(i.id, { action: "photo", url: p.url, verdict: "incorrecte" })}>Incorrecte</button>
                            {p.verdict && <button type="button" disabled={busy} className="text-xs underline text-muted" onClick={() => act(i.id, { action: "photo", url: p.url, verdict: "effacer" })}>Effacer</button>}
                          </div>
                        </figure>
                      ))}
                      {!i.photos.length && <p className="text-muted">Aucune photo : illustration générique affichée.</p>}
                    </div>
                  </section>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
