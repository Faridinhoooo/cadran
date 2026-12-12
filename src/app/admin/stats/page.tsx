import { notFound } from "next/navigation";
import { adminEnabled } from "@/lib/admin";
import { euros } from "@/lib/format";
import { readStats } from "@/lib/local-stats";

export const dynamic = "force-dynamic";

export default function Stats() {
  if (!adminEnabled()) notFound();
  const rows = readStats();
  const total = (key: string) => rows.filter(r => r.kind === key).reduce((n, r) => n + r.n, 0);
  const count = total("quiz");
  return <div className="mx-auto max-w-6xl px-5 py-10">
    <p className="eyebrow">Administration · Essais locaux</p>
    <h1 className="display text-4xl my-4">Activité du comparateur</h1>
    <p className="text-muted">Compteurs de test sur cet ordinateur, effacés si le dossier de compilation est nettoyé. Aucune mesure du trafic public.</p>
    <div className="grid gap-4 my-6 sm:grid-cols-3">
      {[["Questionnaires terminés",count],["Budget moyen",count ? euros(total("budget") / 100 / count) : "—"],["Clics sortants",total("clic")]].map(([label,n]) =>
        <div key={label} className="bg-panel rounded-3xl p-6 border border-line">{label}<p className="display text-3xl mt-2">{n}</p></div>)}
    </div>
    <div className="grid gap-4 md:grid-cols-3">
      {[["marque","Marques demandées"],["fiche","Fiches consultées"],["clic","Sites de destination"]].map(([key,title]) =>
        <section key={key} className="bg-panel rounded-3xl p-6 border border-line">
          <h2 className="display text-xl mb-4">{title}</h2>
          {!total(key) && <p className="text-muted">Aucune donnée locale</p>}
          {rows.filter(r => r.kind === key).map(r => <p key={r.label} className="flex justify-between gap-3 py-2"><span>{r.label}</span><b>{r.n}</b></p>)}
        </section>)}
    </div>
    <p className="mt-4 text-sm text-muted">Les marques sont celles que tu sélectionnes dans le questionnaire. Les clics comptent les liens vers les sites répertoriés, y compris les comparateurs. Une même personne peut effectuer plusieurs actions.</p>
  </div>;
}
