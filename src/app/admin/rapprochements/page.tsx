import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminEnabled } from "@/lib/admin";
import { readProposals } from "../../../../scripts/feed-matching";
import { MatchReview } from "@/components/MatchReview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rapprochements des flux marchands", robots: { index: false, follow: false } };

export default function MatchesPage() {
  if (!adminEnabled()) notFound();
  const file = readProposals();
  const list = Object.values(file.proposals).sort((a, b) => (a.status === "a_valider" ? 0 : 1) - (b.status === "a_valider" ? 0 : 1) || b.last_seen.localeCompare(a.last_seen));
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-red">Administration locale — invisible en ligne</p>
      <h1 className="text-3xl font-bold mt-2">Rapprochements des flux marchands</h1>
      <p className="text-muted mt-2 max-w-3xl text-sm">
        Lignes de flux dont l&apos;EAN ou la référence sont inconnus du catalogue. Rien n&apos;est publié sans validation :
        valider écrit la correspondance dans <code>data/sources/correspondances-flux.json</code>, appliquée au build suivant
        avec les contrôles habituels (capacité, état, EPREL). Une proposition bloquée ne peut pas être validée.
      </p>
      <MatchReview items={list} />
    </div>
  );
}
