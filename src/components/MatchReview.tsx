"use client";
import { useState } from "react";
import type { Proposal } from "../../scripts/feed-matching";

const LABEL: Record<Proposal["status"], string> = { a_valider: "À valider", incomplet: "Bloquée", valide: "Validée", rejete: "Rejetée" };

/** Rend cliquables les adresses citées dans une preuve. */
function withLinks(text: string) {
  return text.split(/(https?:\/\/[^\s;)]+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? <a key={i} href={part} target="_blank" rel="noreferrer" className="underline break-all">{part}</a> : part);
}

export function MatchReview({ items }: { items: Proposal[] }) {
  const [list, setList] = useState(items);
  const [error, setError] = useState<string | null>(null);
  const [feed, setFeed] = useState<string>("tous");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const feeds = [...new Set(list.flatMap((p) => p.feeds))].sort();
  const shown = feed === "tous" ? list : list.filter((p) => p.feeds.includes(feed));
  const ready = shown.filter((p) => p.status === "a_valider");
  async function decide(key: string, action: "valider" | "rejeter" | "annuler"): Promise<boolean> {
    setError(null);
    const r = await fetch("/api/admin/rapprochement", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, action }) });
    const j = await r.json().catch(() => ({ error: "réponse illisible" }));
    if (!r.ok) { setError(`${key} : ${j.error ?? "erreur"}`); return false; }
    setList((l) => l.map((p) => (p.key === key ? j.proposal : p)));
    return true;
  }
  const toggle = (key: string) => setSelected((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  // Validation groupée : chaque proposition passe par la même route et les mêmes contrôles qu'une validation unitaire.
  async function validateSelection() {
    const keys = ready.filter((p) => selected.has(p.key));
    if (!keys.length) return;
    const summary = keys.map((p) => `${p.scheme === "gtin" ? "EAN" : "Réf."} ${p.value} → ${p.candidate?.model_name} ${p.candidate?.storage_gb} Go`).join("\n");
    if (!window.confirm(`Valider ${keys.length} proposition(s) ?\n\n${summary}`)) return;
    setBusy(true);
    let ok = 0;
    for (const p of keys) if (await decide(p.key, "valider")) ok++; else break;
    setBusy(false);
    setSelected(new Set());
    if (ok < keys.length) setError((e) => `${ok}/${keys.length} validée(s), arrêt sur erreur — ${e ?? ""}`);
  }
  if (!list.length) return <p className="mt-8 text-muted">Aucune proposition. Elles apparaissent après un import de flux exécuté sur cet ordinateur.</p>;
  return (
    <div className="mt-8">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <label>Source{" "}
          <select className="rounded-lg border border-line px-2 py-1" value={feed} onChange={(e) => { setFeed(e.target.value); setSelected(new Set()); }}>
            <option value="tous">toutes ({list.length})</option>
            {feeds.map((f) => <option key={f} value={f}>{f} ({list.filter((p) => p.feeds.includes(f)).length})</option>)}
          </select>
        </label>
        <button type="button" className="rounded-lg border border-line px-3 py-1 hover:border-text/40" onClick={() => setSelected(new Set(ready.map((p) => p.key)))}>Sélectionner les {ready.length} à valider</button>
        <button type="button" className="rounded-lg border border-line px-3 py-1 hover:border-text/40" onClick={() => setSelected(new Set())}>Tout désélectionner</button>
        <button type="button" disabled={busy || !selected.size} className="rounded-lg border border-line px-3 py-1 font-semibold hover:border-text/40 disabled:opacity-40" onClick={validateSelection}>
          {busy ? "Validation…" : `Valider la sélection (${ready.filter((p) => selected.has(p.key)).length})`}
        </button>
      </div>
      {error && <p className="mb-4 text-red text-sm">{error}</p>}
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {shown.map((p) => (
          <li key={p.key} className="px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {p.status === "a_valider" && <input type="checkbox" aria-label={`Sélectionner ${p.value}`} checked={selected.has(p.key)} onChange={() => toggle(p.key)} />}
              <span className="font-semibold">{p.observed.title}</span>
              <span className="text-muted">{p.scheme === "gtin" ? "EAN" : "Réf."} {p.value}</span>
              <span className="rounded-full border border-line px-2">{LABEL[p.status]}</span>
              <span className="text-muted ml-auto">vu {p.seen_count} fois · {p.feeds.join(", ")} · dernier {p.last_seen.slice(0, 10)}</span>
            </div>
            <p className="mt-1">
              Proposition : {p.candidate ? `${p.candidate.model_name} — ${p.candidate.storage_gb} Go${p.candidate.ram_gb ? ` / ${p.candidate.ram_gb} Go RAM` : ""}` : "aucune"}
              {p.observed.color ? ` · couleur du flux : ${p.observed.color}` : ""}
            </p>
            {p.evidence.length > 0 && (
              <ul className="text-muted list-disc pl-5">
                {p.evidence.map((e, i) => <li key={i}>{withLinks(e)}</li>)}
              </ul>
            )}
            {p.blockers.length > 0 && <p className="text-red">Blocages : {p.blockers.join(" ; ")}</p>}
            <div className="mt-2 flex gap-2">
              {p.status === "a_valider" && <button type="button" className="rounded-lg border border-line px-3 py-1 hover:border-text/40" onClick={() => decide(p.key, "valider")}>Valider</button>}
              {(p.status === "a_valider" || p.status === "incomplet") && <button type="button" className="rounded-lg border border-line px-3 py-1 hover:border-text/40" onClick={() => decide(p.key, "rejeter")}>Rejeter</button>}
              {(p.status === "valide" || p.status === "rejete") && <button type="button" className="rounded-lg border border-line px-3 py-1 hover:border-text/40" onClick={() => decide(p.key, "annuler")}>Annuler la décision</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
