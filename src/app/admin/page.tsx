import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminEnabled } from "@/lib/admin";
import { getDb } from "@/lib/db";
import { loadFacts, readValidations } from "@/lib/validation-data";
import { budgetOf, KEY_SPECS } from "@/lib/validation";
import { AdminDashboard, type AdminItem } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administration du catalogue", robots: { index: false, follow: false } };

export default function AdminPage() {
  if (!adminEnabled()) notFound();
  const manual = readValidations().models;
  const items: AdminItem[] = loadFacts(getDb()).map((r) => {
    const sources: AdminItem["sources"] = [];
    if (r.release_source) sources.push({ what: `Date de sortie (${r.release_level})`, name: r.release_source, url: r.release_source.match(/https?:\/\/[^\s)]+/)?.[0] ?? null });
    if (r.audit?.fr_url) sources.push({ what: "Présence en France", name: r.audit.fr_kind ?? "preuve", url: r.audit.fr_url });
    for (const [key, label] of KEY_SPECS) {
      const f = r.specs[key];
      if (f) sources.push({ what: `${label} : ${typeof f.value === "object" ? JSON.stringify(f.value) : String(f.value)} (${f.level})`, name: f.source_name, url: f.source_url });
    }
    if (r.support) sources.push({ what: `Mises à jour (${r.support.level ?? "?"})`, name: r.support.source_name ?? "—", url: r.support.policy_url ?? r.support.source_url });
    return {
      id: r.id, name: r.name, brand: r.brand_name, release_date: r.release_date, publicNow: r.publicNow, auditDecision: r.auditDecision,
      configs: r.configs.filter((c) => c.storage_gb > 0).map((c) => `${c.storage_gb} Go${c.ram_gb ? ` / ${c.ram_gb} Go RAM` : ""}`),
      evaluation: r.evaluation, budget: budgetOf(r.evaluation.price?.amount), sources,
      photos: r.media.map((p) => ({ url: p.url, source_url: p.source_url, provider: p.provider, verdict: manual[r.id]?.photos?.[p.url] ?? null })),
      validated_at: manual[r.id]?.validated_at ?? null,
    };
  });
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-red">Administration locale — invisible en ligne</p>
      <h1 className="text-3xl font-bold mt-2">Validation du catalogue</h1>
      <p className="text-muted mt-2 max-w-3xl text-sm">
        Statuts calculés à partir des sources enregistrées. Étape A : <strong>aucun effet sur le site public</strong> (les fiches
        restent affichées selon la règle actuelle). Les décisions sont écrites dans <code>data/sources/validations.json</code>.
      </p>
      <AdminDashboard items={items} />
    </div>
  );
}
