"use client";
import { useState } from "react";
import type { Proposal } from "../../scripts/feed-matching";

const LABEL: Record<Proposal["status"], string> = { a_valider: "À valider", incomplet: "Bloquée", valide: "Validée", rejete: "Rejetée" };

export function MatchReview({ items }: { items: Proposal[] }) {
  const [list, setList] = useState(items);
  const [error, setError] = useState<string | null>(null);
  async function decide(key: string, action: "valider" | "rejeter" | "annuler") {
    setError(null);
    const r = await fetch("/api/admin/rapprochement", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, action }) });
    const j = await r.json().catch(() => ({ error: "réponse illisible" }));
    if (!r.ok) { setError(j.error ?? "erreur"); return; }
    setList((l) => l.map((p) => (p.key === key ? j.proposal : p)));
  }
  if (!list.length) return <p className="mt-8 text-muted">Aucune proposition. Elles apparaissent après un import de flux exécuté sur cet ordinateur.</p>;
  return (
    <div className="mt-8">
      {error && <p className="mb-4 text-red text-sm">{error}</p>}
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {list.map((p) => (
          <li key={p.key} className="px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold">{p.observed.title}</span>
              <span className="text-muted">{p.scheme === "gtin" ? "EAN" : "Réf."} {p.value}</span>
              <span className="rounded-full border border-line px-2">{LABEL[p.status]}</span>
              <span className="text-muted ml-auto">vu {p.seen_count} fois · {p.feeds.join(", ")} · dernier {p.last_seen.slice(0, 10)}</span>
            </div>
            <p className="mt-1">
              Proposition : {p.candidate ? `${p.candidate.model_name} — ${p.candidate.storage_gb} Go${p.candidate.ram_gb ? ` / ${p.candidate.ram_gb} Go RAM` : ""}` : "aucune"}
              {p.observed.color ? ` · couleur du flux : ${p.observed.color}` : ""}
            </p>
            {p.evidence.length > 0 && <p className="text-muted">Preuves : {p.evidence.join(" ; ")}</p>}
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
