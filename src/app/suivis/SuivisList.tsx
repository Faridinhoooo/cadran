"use client";

import { IconExternal } from "@/components/Icons";
import Link from "next/link";
import { useEffect, useState } from "react";
import { readWatches, useWatches, writeWatches } from "@/components/PriceWatch";

type Best = { amount: number; kind: string; seller: string; url: string };
type Prices = Record<string, { neuf?: Best; reconditionne?: Best }>;

const fmt = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} €`;

export function SuivisList({ rel }: { rel: string }) {
  const list = useWatches();
  const [prices, setPrices] = useState<Prices | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!list?.length || prices) return;
    fetch("/api/prix").then((r) => (r.ok ? r.json() : Promise.reject())).then(setPrices).catch(() => setFailed(true));
  }, [list, prices]);

  if (list === null) return <p className="text-muted mt-6">Chargement…</p>;
  if (!list.length)
    return (
      <div className="mt-6">
        <p className="text-muted">Tu ne suis aucun prix pour l&apos;instant. Sur la fiche d&apos;un téléphone, choisis une capacité puis « Suivre le prix ».</p>
        <Link href="/catalogue" className="btn btn-primary mt-4">Ouvrir le catalogue</Link>
      </div>
    );

  return (
    <>
      {failed && <p className="text-warn mt-6">Impossible de récupérer les prix actuels. Réessaie dans un instant.</p>}
      <ul className="mt-6 grid gap-3">
        {list.map((w) => {
          const p = prices?.[w.configId];
          const best = [p?.neuf, p?.reconditionne].filter((x): x is Best => !!x).sort((a, b) => a.amount - b.amount)[0] ?? null;
          const reached = best !== null && best.amount <= w.target;
          return (
            <li key={w.configId} className={`bg-panel rounded-3xl p-5 border ${reached ? "border-ok" : "border-transparent"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/telephone/${w.modelId}?go=${w.storageGb}`} className="font-extrabold text-lg hover:text-red">
                  {w.name} <span className="text-muted font-semibold">{w.storage}</span>
                </Link>
                <span className="text-sm text-muted">Cible : <strong className="text-text tabular-nums">{fmt(w.target)}</strong></span>
              </div>
              <p className="mt-2 text-sm">
                {prices === null && !failed ? "Prix actuel en cours de chargement…"
                  : best === null ? "Aucune offre vérifiée en ce moment pour cette capacité."
                  : reached ? <span className="text-ok font-semibold">Prix cible atteint : {fmt(best.amount)} chez {best.seller}</span>
                  : <>Meilleur prix actuel : <strong className="tabular-nums">{fmt(best.amount)}</strong> chez {best.seller}, encore {fmt(Math.round((best.amount - w.target) * 100) / 100)} au-dessus de ta cible.</>}
              </p>
              <div className="flex flex-wrap gap-3 mt-3 text-sm">
                {reached && best && <a href={best.url} target="_blank" rel={rel} className="btn btn-primary min-h-[40px]">Voir l&apos;offre <IconExternal /><span className="sr-only"> (nouvel onglet)</span></a>}
                <button type="button" className="underline text-muted min-h-[40px]" onClick={() => writeWatches(readWatches().filter((x) => x.configId !== w.configId))}>Ne plus suivre</button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted mt-4">
        Tes suivis sont enregistrés uniquement dans ce navigateur : ils ne sont envoyés nulle part. La page télécharge la liste complète des prix
        actuels et la compare sur ton appareil.
      </p>
    </>
  );
}
