import type { Metadata } from "next";
import { SegmentBadge } from "@/components/SegmentBadge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ASPECTS, verdictLabel } from "@/lib/reviews";
import { auditFor, pressReviewsFor, configsFor, getBrand, getModel, marketFor, mediaFor, specsFor, specMap, supportFor, type OfferRow, type SpecRow } from "@/lib/queries";
import { isFresh, OFFER_MAX_AGE_DAYS, offerTotal, shownPrice } from "@/lib/engine";
import { priceStatus } from "@/lib/price";
import { PriceTag } from "@/components/PriceTag";
import { NR, dateFr, dateTimeFr, euros, releaseLabel, sourceLabel, specText, storageLabel } from "@/lib/format";
import { securityDeadline, upgradesDeadline } from "@/lib/support";
import { Gallery } from "@/components/Gallery";
import { ShopLinks, UsedLinks } from "@/components/ShopLinks";
import { swatches } from "@/lib/colors";
import { cameraLayout } from "@/lib/camera-layout";
import { KeySpecs, describe } from "@/components/KeySpecs";
import { MoreSpecsButton } from "@/components/MoreSpecsButton";
import { scales } from "@/lib/scales";
import { SEGMENT_LABELS, segmentOf } from "@/lib/chips";
import { Crumbs } from "@/components/ui";
import { SpecSheet, type SpecLine } from "@/components/SpecSheet";
import { CompareToggle, CompareTray } from "@/components/CompareTray";
import { MARKET_WINDOW_DAYS } from "@/lib/market";
import { offerRel, siteConfig } from "@/lib/site-config";
import { buildFaq } from "@/lib/faq";
import { alternatives, verdict } from "@/lib/insights";
import { altPool } from "@/lib/alt-pool";
import { loadHistory } from "@/lib/price-history";
import { PriceHistory } from "@/components/PriceHistory";
import { Alternatives, SupportTimeline, VerdictBox } from "@/components/Insights";
import { PriceWatchButton } from "@/components/PriceWatch";
import { ShareButton } from "@/components/ShareButton";
import { thumbnails } from "@/lib/queries";
import { Advice, Battery, Fold, Glance, Indices, Performance, type GlanceItem } from "@/components/Sheet";
import { chipMeasure, marketReference } from "@/lib/chip-measure";

/** Fiches affichées avec la nouvelle structure (aperçu local avant généralisation). */
const SHEET_V2 = new Set(["samsung-galaxy-z-flip8"]);
const hoursLabel = (h: number) => { const H = Math.floor(h), M = Math.round((h - H) * 60); return M ? `${H} h ${String(M).padStart(2, "0")}` : `${H} h`; };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fr = (n: number) => n.toLocaleString("fr-FR");
const noScore = (estimated: boolean) => (t: string) => t.replace(/\s*\(indice [^)]*PickJust[^)]*\)/gi, estimated ? " (niveau estimé)" : "").replace(/\s*\(indice PickJust[^)]*\)/gi, "");

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ go?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const id = (await params).id;
  const m = getModel(id);
  if (!m) return { title: "Téléphone introuvable", robots: { index: false } };
  const sp = specMap(specsFor(id));
  const facts = [
    typeof sp.screen_in === "number" ? `écran ${String(sp.screen_in).replace(".", ",")}″` : null,
    typeof sp.battery_mah === "number" ? `batterie ${sp.battery_mah} mAh` : null,
    typeof sp.chip === "string" ? sp.chip : null,
  ].filter(Boolean);
  return {
    title: m.name,
    description: `${m.name} : prix neuf et reconditionné en France, ${facts.length ? facts.join(", ") + ", " : ""}suivi des mises à jour et sources.`,
    alternates: { canonical: `/telephone/${id}` },
  };
}

/** Données structurées schema.org : uniquement des offres réelles, récentes et en vente. */
function productJsonLd(m: { id: string; name: string; brand_name: string }, image: string | null, offers: { price: number; seller: string; url: string; condition: string }[], base: string) {
  const prices = offers.map((o) => o.price);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: m.name,
    brand: { "@type": "Brand", name: m.brand_name },
    url: `${base}/telephone/${m.id}`,
    ...(image ? { image } : {}),
    ...(offers.length
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "EUR",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: offers.length,
            offers: offers.map((o) => ({
              "@type": "Offer",
              price: o.price,
              priceCurrency: "EUR",
              url: o.url,
              availability: "https://schema.org/InStock",
              itemCondition: o.condition === "neuf" ? "https://schema.org/NewCondition" : "https://schema.org/RefurbishedCondition",
              seller: { "@type": "Organization", name: o.seller },
            })),
          },
        }
      : {}),
  };
}

const GROUPS: { title: string; keys: [string, string][] }[] = [
  { title: "Écran", keys: [["screen_in", "Diagonale"], ["screen_tech", "Technologie"], ["resolution", "Résolution"], ["refresh_hz", "Fréquence"]] },
  { title: "Format", keys: [["height_mm", "Hauteur"], ["width_mm", "Largeur"], ["thickness_mm", "Épaisseur"], ["weight_g", "Poids"]] },
  { title: "Performances", keys: [["chip", "Processeur"], ["ram_gb", "Mémoire vive (RAM)"], ["storage", "Stockage"], ["expandable", "Extension microSD"]] },
  { title: "Photo et vidéo", keys: [["cameras", "Appareils photo arrière"], ["ois", "Stabilisation optique"], ["optical_zoom", "Zoom optique"], ["video", "Principaux modes vidéo"]] },
  { title: "Batterie", keys: [["battery_mah", "Capacité"], ["autonomy_h", "Autonomie (étiquette énergie UE)"], ["eu_battery_cycles", "Cycles de charge (étiquette UE)"], ["charge_w", "Puissance de charge filaire"], ["wireless", "Recharge sans fil"]] },
  { title: "Connectivité et durabilité", keys: [["five_g", "5G"], ["esim", "eSIM"], ["nfc", "NFC"], ["ip", "Indice de protection"], ["eu_repairability", "Réparabilité (étiquette UE)"], ["eu_drop_class", "Résistance aux chutes (étiquette UE)"], ["eu_update_years", "Mises à jour logicielles (engagement UE)"], ["policy", "Politique de mises à jour"]] },
];

function bestBy(offers: OfferRow[], cond: string, today: Date) {
  const fresh = offers.filter((o) => o.condition === cond && isFresh(o, today));
  const withTotal = fresh.filter((o) => offerTotal(o) !== null).sort((a, b) => offerTotal(a)! - offerTotal(b)!);
  return { best: withTotal[0] ?? null, unknownTotal: fresh.filter((o) => offerTotal(o) === null), stale: offers.filter((o) => o.condition === cond && !isFresh(o, today)) };
}

function OfferBlock({ title, offers, cond, today }: { title: string; offers: OfferRow[]; cond: "neuf" | "reconditionne"; today: Date }) {
  const { best, unknownTotal, stale } = bestBy(offers, cond, today);
  const others = offers.filter((o) => o.condition === cond && isFresh(o, today) && o.id !== best?.id);
  return (
    <section className="bg-panel rounded-3xl p-5 cut-sm flex flex-col gap-2" aria-labelledby={`b-${cond}`}>
      <h3 id={`b-${cond}`} className="display text-xl">{title}</h3>
      {best ? (
        <>
          <p className="tag border-ok text-ok self-start">Offre achetable vérifiée</p>
          <p className="text-3xl font-extrabold tabular-nums">{euros(offerTotal(best)!)}</p>
          <p className="text-sm">
            Prix {euros(best.price)} + frais obligatoires {euros(best.mandatory_fees ?? 0)} + livraison {best.shipping === 0 ? "gratuite" : euros(best.shipping ?? 0)}
          </p>
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Vendeur</dt><dd>{best.seller}</dd>
            {best.platform && (<><dt className="text-muted">Plateforme</dt><dd>{best.platform}</dd></>)}
            {cond === "reconditionne" && (<>
              <dt className="text-muted">Grade</dt><dd>{best.grade ?? NR}</dd>
              <dt className="text-muted">Batterie</dt><dd>{best.battery_note ?? "Non documentée sur l'offre relevée"}</dd>
              <dt className="text-muted">Garantie</dt><dd>{best.warranty ?? "Non indiquée sur la page relevée (garantie légale de conformité applicable)"}</dd>
              <dt className="text-muted">Retours</dt><dd>{best.returns_policy ?? NR}</dd>
            </>)}
            {best.variant_label && best.variant_label !== best.color ? (<><dt className="text-muted">Variante relevée</dt><dd>{best.variant_label}</dd></>)
              : best.color && (<><dt className="text-muted">Coloris</dt><dd>{best.color}</dd></>)}
            <dt className="text-muted">Vérifié le</dt><dd>{dateTimeFr(best.checked_at)}</dd>
            <dt className="text-muted">Source</dt><dd>{sourceLabel(best.source)}</dd>
          </dl>
          <a href={best.url} target="_blank" rel={offerRel()} className="btn btn-primary min-h-[44px] text-sm mt-2 self-start">
            Voir l&apos;offre<span className="sr-only"> chez {best.seller} (nouvel onglet)</span>
          </a>
          {others.length > 0 && <p className="text-xs text-muted">{others.length} autre{others.length > 1 ? "s" : ""} offre{others.length > 1 ? "s" : ""} vérifiée{others.length > 1 ? "s" : ""} pour cette capacité.</p>}
          {cond === "reconditionne" && <p className="text-xs text-muted">Un même grade peut recouvrir des critères différents selon le vendeur. Vérifie les conditions avant d&apos;acheter. Les photos de cette page sont un visuel du modèle, pas de l&apos;exemplaire vendu.</p>}
        </>
      ) : unknownTotal.length ? (
        <>
          <p className="tag border-warn/60 text-warn self-start">Prix relevé · frais à vérifier</p>
          <PriceTag offer={unknownTotal[0]} size="lg" />
          <p className="text-sm text-muted">{unknownTotal[0].shipping_note ?? `Les frais de livraison de ${unknownTotal[0].seller} ne sont pas publiés.`}</p>
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Vendeur</dt><dd>{unknownTotal[0].seller}{unknownTotal[0].platform ? ` · ${unknownTotal[0].platform}` : ""}</dd>
            {(unknownTotal[0].variant_label ?? unknownTotal[0].color) && (<><dt className="text-muted">Variante relevée</dt><dd>{unknownTotal[0].variant_label ?? unknownTotal[0].color}</dd></>)}
            <dt className="text-muted">Relevé le</dt><dd>{dateTimeFr(unknownTotal[0].checked_at)}</dd>
            <dt className="text-muted">Source</dt><dd>{sourceLabel(unknownTotal[0].source)}</dd>
          </dl>
          <a href={unknownTotal[0].url} target="_blank" rel={offerRel()} className="btn btn-primary min-h-[44px] text-sm mt-2 self-start">
            Vérifier chez le vendeur<span className="sr-only"> {unknownTotal[0].seller}, nouvel onglet</span>
          </a>
          {cond === "reconditionne" && <p className="text-xs text-muted">Un même grade peut recouvrir des critères différents selon le vendeur. Vérifie les conditions avant d&apos;acheter. Les photos de cette page sont un visuel du modèle, pas de l&apos;exemplaire vendu.</p>}
        </>
      ) : (
        stale.length ? (
        (() => {
          const out = stale.filter((o) => o.stock === "rupture").sort((x, y) => y.checked_at.localeCompare(x.checked_at))[0];
          return out ? (
            <div>
              <p className="text-warn font-semibold">En rupture chez {out.seller}</p>
              <p className="text-sm text-muted">Dernier prix affiché {euros(out.price)} pour cette capacité, relevé le {dateTimeFr(out.checked_at)}. Non utilisé pour les recommandations.</p>
              <a href={out.url} className="text-sm underline" target="_blank" rel={offerRel()}>Voir la page du vendeur</a>
            </div>
          ) : (
            <p className="text-warn font-semibold">Prix à actualiser <span className="block text-sm text-muted font-normal">Le dernier prix relevé date de plus de {OFFER_MAX_AGE_DAYS} jours ou l&apos;offre n&apos;est plus en vente.</span></p>
          );
        })()
      ) : (
        <p className="text-muted">Aucune offre relevée pour cette capacité.</p>
      )
      )}
    </section>
  );
}

export default async function Page({ params, searchParams }: Params) {
  const { id } = await params;
  const { go } = await searchParams;
  const m = getModel(id);
  if (!m) notFound();
  const today = new Date();
  const brand = getBrand(m.brand_id)!;
  const specRows = specsFor(id);
  const specs = specMap(specRows);
  const measured = specMap(specRows, "mesure");
  // Maquette 3D : seulement si les trois dimensions sont connues (sinon aucune proportion réelle à montrer).
  const dimH = Number(specs.height_mm), dimW = Number(specs.width_mm), dimT = Number(specs.thickness_mm);
  const sw = swatches(specs.colors);
  const layout3d = cameraLayout(m.id);
  const mock3d = dimH > 0 && dimW > 0 && dimT > 0
    ? { name: m.name, heightMm: dimH, widthMm: dimW, thicknessMm: dimT, form: m.form_factor, lenses: layout3d.rings ?? (typeof specs.cameras === "string" ? (specs.cameras.match(/\d+ ?(?:Mpx|MP)/gi)?.length || 1) : (layout3d.lenses ?? 2)), swatches: sw.list, officialColors: sw.official, layout: layout3d }
    : null;
  const support = supportFor(id);
  const audit = auditFor(id);
  const press = pressReviewsFor(id);
  const configs = configsFor(id);
  const media = mediaFor(id);
  const sel = configs.find((c) => String(c.storage_gb) === go) ?? configs.find((c) => c.offers.some((o) => isFresh(o, today))) ?? configs[0];
  const offers = sel?.offers ?? [];
  const market = sel ? marketFor(sel.id, today) : null;
  const sec = securityDeadline(support, today);
  const upg = upgradesDeadline(support, today);
  const rel = releaseLabel(m);
  const officialSources = [...new Map(specRows.filter((r) => r.level === "officiel" && r.source_url).map((r) => [r.source_url!, { url: r.source_url!, name: r.source_name, checked: r.checked_at ?? "" }])).values()];
  // Tuile de prix : coût total confirmé, sinon prix affiché hors frais, sinon « Prix à actualiser ».
  const tile = (cond: "neuf" | "reconditionne"): [string | null, string | null] => {
    const b = bestBy(offers, cond, today);
    if (b.best) { const p = priceStatus(b.best); return [euros(p.amount), `${b.best.seller} · ${p.label}`]; }
    const u = [...b.unknownTotal].sort((x, y) => shownPrice(x) - shownPrice(y))[0];
    if (u) { const p = priceStatus(u); return [euros(p.amount), `${u.seller} · ${p.label}`]; }
    if (b.stale.length) return [null, "Prix à actualiser"];
    return [null, null];
  };
  /** Montant de la meilleure offre récente d'un état (même règle que la tuile), null sans offre. */
  const amountOf = (cond: "neuf" | "reconditionne"): number | null => {
    const b = bestBy(offers, cond, today);
    if (b.best) return priceStatus(b.best).amount;
    const u = [...b.unknownTotal].sort((x, y) => shownPrice(x) - shownPrice(y))[0];
    return u ? priceStatus(u).amount : null;
  };
  const priceNew = amountOf("neuf"), priceRefurb = amountOf("reconditionne");
  const currentBest = priceNew !== null || priceRefurb !== null ? Math.min(priceNew ?? Infinity, priceRefurb ?? Infinity) : null;
  const v = verdict({
    specs, measured, security: sec, reviews: press, ram: sel?.ram_gb ?? (typeof specs.ram_gb === "number" ? specs.ram_gb : null),
    imported: /^import/.test(audit?.fr_kind ?? ""),
  });
  const pool = altPool();
  const self = pool.find((x) => x.id === id);
  const alts = self ? alternatives(self, pool) : [];
  const history = sel ? loadHistory()[sel.id] ?? {} : {};
  const affiliate = siteConfig().affiliate;

  const specRow = (key: string, kind: SpecRow["kind"]) => specRows.find((r) => r.key === key && r.kind === kind) ?? null;
  type Row = { value: string; kind: SpecRow["kind"] | null; level: string | null; url: string | null; checked: string | null };
  const row = (key: string): Row => {
    const none: Row = { value: NR, kind: null, level: null, url: null, checked: null };
    if (key === "storage") {
      if (!configs.length) return none;
      const off = specRow("height_mm", "annonce");
      return { value: configs.map((c) => storageLabel(c.storage_gb)).join(" / "), kind: "annonce", level: off?.level ?? "editorial", url: off?.source_url ?? null, checked: off?.checked_at ?? null };
    }
    if (key === "policy")
      return support?.upgrade_commitment ? { value: support.upgrade_commitment, kind: "annonce", level: support.level ?? "communautaire", url: support.policy_url, checked: support.checked_at } : none;
    if (key in measured) {
      const r = specRow(key, "mesure")!;
      return { value: specText(key, measured[key]), kind: "mesure", level: r.level, url: r.source_url, checked: r.checked_at };
    }
    if (key === "ram_gb" && sel?.ram_gb && !(key in specs)) return { value: specText("ram_gb", sel.ram_gb), kind: "annonce", level: "editorial", url: null, checked: null };
    const r = specRow(key, "annonce");
    // Fréquence : maximum des réglages, et celui d'un mode jeu dédié quand le fabricant le publie à part.
    const extra = key === "refresh_hz" && specs.refresh_game_hz ? ` (${specText(key, specs.refresh_game_hz)} en mode jeu)` : "";
    return r ? { value: specText(key, specs[key]) + extra, kind: "annonce", level: r.level, url: r.source_url, checked: r.checked_at } : none;
  };

  const specValues = GROUPS.flatMap((g) => g.keys).map(([k, label]) => ({ label, r: row(k) }));
  const hiddenSpecs = specValues.filter((x) => !x.r.kind).length;
  const specLines: SpecLine[] = [
    { label: "Marque", value: m.brand_name, level: null, url: null },
    ...(m.series_name ? [{ label: "Gamme", value: m.series_name, level: null, url: null }] : []),
    ...(m.release_date ? [{ label: "Sortie", value: rel.date, level: m.release_level ?? "editorial", url: null }] : []),
    ...(support?.os_launch ? [{ label: "Système au lancement", value: support.os_launch, level: support.level ?? "communautaire", url: support.source_url ?? null }] : []),
    ...specValues.filter((x) => x.r.kind).map((x) => ({ label: x.label, value: String(x.r.value), level: x.r.level ?? "editorial", url: x.r.url, measured: x.r.kind === "mesure" })),
  ];

  const followLines: SpecLine[] = [
    {
      label: "Mises à jour Android / iOS",
      value: upg.state === "inconnue" ? "Fin non annoncée" : upg.state === "periode_terminee" ? "Terminées"
        : `${upg.precision === "mois" ? "Jusqu'en" : "Jusqu'au"} ${upg.dateLabel}`,
      level: upg.state === "inconnue" ? null : support?.level ?? "communautaire", url: support?.source_url ?? null,
    },
    {
      label: "Correctifs de sécurité",
      value: sec.state === "inconnue" ? (sec.announcedYears ? `${String(sec.announcedYears).replace(".", ",")} ans annoncés · date de départ non publiée, temps restant à vérifier` : "Fin non annoncée")
        : sec.state === "periode_terminee" ? "Terminés"
        : `${sec.precision === "mois" ? "Jusqu'en" : "Jusqu'au"} ${sec.dateLabel}`,
      level: sec.state === "inconnue" && !sec.announcedYears ? null : support?.level ?? "communautaire", url: support?.source_url ?? null,
    },
    { label: "Sortie", value: m.release_date ? rel.date : "Non communiquée", level: m.release_date ? m.release_level ?? "editorial" : null, url: null },
    // Deux preuves distinctes de la date de sortie : réseau 5G de la variante, proposition en France depuis 2023.
    { label: "Réseau mobile", value: audit?.net5g === "oui" ? `5G (vérifié le ${audit.net5g_checked ? dateFr(audit.net5g_checked) : "—"})` : audit?.net5g === "non" ? "4G uniquement" : NR, level: audit?.net5g === "oui" ? "officiel" : null, url: audit?.net5g_url ?? null },
    { label: "Proposé en France", value: audit?.fr_kind ? `${audit.fr_kind}${audit.fr_date ? `, preuve du ${dateFr(audit.fr_date)}` : ""}` : NR, level: /^boutique officielle|ANFR/.test(audit?.fr_kind ?? "") ? "officiel" : null, url: audit?.fr_url ?? null },
    ...(audit?.model_code ? [{ label: "Code modèle", value: audit.model_code, level: null, url: null }] : []),
    { label: "Origine de la marque", value: brand.origin_country ?? NR, level: null, url: brand.source_url ?? null },
  ];

  /** Capacité, prix par état et actions : sous la présentation sur ordinateur, après les caractéristiques sur mobile. */
  const priceBlock = (k: string) => (
    <>
    {configs.length > 0 && (
      <div className="mt-5">
        <p className="text-sm font-semibold mb-2" id={`cap-${k}`}>Capacité</p>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`cap-${k}`}>
          {configs.map((c) => (
            <Link key={c.id} href={`/telephone/${id}?go=${c.storage_gb}`} scroll={false} aria-current={c.id === sel?.id ? "true" : undefined}
              className={`px-5 py-2.5 min-h-[44px] border-2 rounded-full font-semibold ${c.id === sel?.id ? "border-red bg-red-soft" : "border-line hover:border-text/30"}`}>
              {c.id === sel?.id && <span aria-hidden>✓ </span>}{storageLabel(c.storage_gb)}
            </Link>
          ))}
        </div>
      </div>
    )}

    {/* Prix par état : l'information qui aide à décider, avant les caractéristiques */}
    <div className="mt-6 grid grid-cols-3 gap-px bg-line border border-line rounded-2xl overflow-hidden" role="group" aria-label={`Prix ${sel ? `en ${storageLabel(sel.storage_gb)}` : ""}`}>
      {([
        ["Neuf", ...tile("neuf")],
        ["Reconditionné", ...tile("reconditionne")],
        ["Occasion (cote)", market?.ok ? euros(market.median) : null, market?.ok ? "médiane des annonces" : null],
      ] as const).map(([label, price, sub]) => (
        <div key={label} className="bg-panel p-3 sm:p-4">
          <p className="text-[11px] uppercase tracking-wider text-muted font-bold">{label}</p>
          <p className={`mt-1 tabular-nums ${price ? "text-xl sm:text-2xl font-extrabold" : "text-sm text-muted"}`}>{price ?? "Pas d'offre vérifiée"}</p>
          {sub && <p className="text-xs text-muted mt-0.5">{sub}</p>}
        </div>
      ))}
    </div>
    {priceNew !== null && priceRefurb !== null && priceRefurb < priceNew && (
      <p className="text-sm mt-2">
        <span className="font-semibold text-ok">{euros(Math.round(priceNew - priceRefurb))} d&apos;économie en reconditionné</span>{" "}
        <span className="text-muted">(−{Math.round((1 - priceRefurb / priceNew) * 100)} % par rapport au neuf, même capacité)</span>
      </p>
    )}
    <p className="text-xs text-muted mt-1.5">Prix {sel ? `en ${storageLabel(sel.storage_gb)}` : ""} : « frais inclus » quand le vendeur publie tous ses frais, sinon « hors frais ». <a href="#prix" className="underline">Détail des offres</a> · <a href="#occasion-liens" className="underline">En occasion</a> · <a href="#ailleurs" className="underline">Comparer ailleurs</a></p>

    <div className="mt-5 flex flex-wrap items-center gap-3">
      <MoreSpecsButton target="tout">Toutes les caractéristiques ↓</MoreSpecsButton>
      <CompareToggle id={id} name={m.name} />
      <ShareButton title={`${m.name} sur PickJust`} text={v?.headline} />
    </div>
    {sel && (
      <div className="mt-3">
        <PriceWatchButton configId={sel.id} modelId={id} name={m.name} storage={storageLabel(sel.storage_gb)} storageGb={sel.storage_gb} current={currentBest} />
      </div>
    )}
    <p className="text-xs text-muted mt-3">
      {affiliate
        ? "Certains liens vers les vendeurs sont affiliés : PickJust peut toucher une commission, sans effet sur le classement ni sur le prix payé."
        : "Classement et prix indépendants : PickJust ne touche aucune commission sur les ventes."}{" "}
      <Link href="/classement" className="underline">Comment nous classons</Link>
    </p>
    </>
  );

  const offersBody = (
    <>
        <div className="grid md:grid-cols-3 gap-4 mt-4">
            <OfferBlock title="Neuf" offers={offers} cond="neuf" today={today} />
            <OfferBlock title="Reconditionné professionnel" offers={offers} cond="reconditionne" today={today} />
            <section className="bg-panel rounded-3xl p-5 cut-sm" aria-labelledby="b-occ">
              <h3 id="b-occ" className="display text-xl">Occasion entre particuliers</h3>
              <p className="tag mt-2">Estimation de marché, pas une offre</p>
              {market?.ok ? (
                <>
                  <p className="text-3xl font-extrabold tabular-nums mt-2">{euros(market.median)}</p>
                  <p className="text-sm">Fourchette centrale : {euros(market.p25)} – {euros(market.p75)} · {market.count} annonces du {dateFr(market.from)} au {dateFr(market.to)}</p>
                  <p className="text-xs text-muted mt-2">Prix demandés par les vendeurs sur eBay France (API officielle), hors frais de livraison et de protection acheteur. Annonces pour pièces, bloquées, accessoires et vendeurs peu évalués exclues.</p>
                </>
              ) : (
                <>
                  <p className="mt-3 font-semibold">Trop peu d&apos;annonces comparables pour estimer le prix</p>
                  <p className="text-xs text-muted mt-2">
                    Fenêtre de {MARKET_WINDOW_DAYS} jours, minimum 5 annonces du même modèle, même capacité et état comparable.
                    Source : annonces d&apos;occasion eBay France (API officielle), actualisées chaque jour dès que l&apos;accès est configuré.
                  </p>
                </>
              )}
            </section>
          </div>
          <div className="mt-4">
            <UsedLinks brand={m.brand_name} name={m.name} storageGb={sel?.storage_gb || null} emphasis={!offers.some((o) => o.available)} />
          </div>
          <div className="mt-4">
            <ShopLinks brand={m.brand_name} name={m.name} storageGb={sel?.storage_gb || null}
              title={offers.some((o) => o.available) ? "Comparer les prix ailleurs" : "Voir les prix chez les vendeurs"} />
          </div>
      </>
  );
  const testsBody = (
    <>
        {ASPECTS.some((a) => press[a]) ? (
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {ASPECTS.map((a) => {
                const r = press[a];
                const name = a === "video" ? "Vidéo" : a === "photo" ? "Photo" : "Autonomie réelle";
                return (
                  <div key={a} className="bg-panel rounded-3xl p-4">
                    <dt className="text-sm text-muted">{name}</dt>
                    <dd className={`font-bold text-lg ${r?.verdict === "tres_bon" ? "text-ok" : r?.verdict === "faible" ? "text-warn" : ""}`}>
                      {r ? verdictLabel(r.verdict) : <span className="text-muted font-normal text-base">Pas assez de tests</span>}
                    </dd>
                    {r && (
                      <dd className="text-xs text-muted mt-1">
                        {r.count} tests :{" "}
                        {r.sources.map((s, i) => (
                          <span key={s.url + a}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-text">{s.source}</a></span>
                        ))}
                      </dd>
                    )}
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="mt-3 text-muted">Pas encore assez de tests publiés pour ce modèle : seul l&apos;équipement annoncé est pris en compte.</p>
          )}
      </>
  );
  const faqBlock = (
(() => {
        const t = (c: "neuf" | "reconditionne") => { const [p, sub] = tile(c); return p ? `${p}${sub ? ` (${sub})` : ""}` : null; };
        const faq = buildFaq({ name: m.name, brand: m.brand_name, release: m.release_date ? rel.date : null, specs, net5g: audit?.net5g ?? null, priceNew: t("neuf"), priceRefurb: t("reconditionne") });
        if (!faq.length) return null;
        return (
          <section aria-labelledby="faq" className="mt-12">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
              "@context": "https://schema.org", "@type": "FAQPage",
              mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            }).replace(/</g, "\\u003c") }} />
            <h2 id="faq" className="display text-2xl sm:text-3xl mb-4">Questions fréquentes</h2>
            <div className="bg-panel rounded-3xl divide-y divide-line overflow-hidden">
              {faq.map((f) => (
                <details key={f.q} className="group">
                  <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-5 py-4 min-h-[56px] flex items-center justify-between gap-4 font-semibold hover:bg-panel-2">
                    <span>{f.q}</span>
                    <span aria-hidden className="text-muted shrink-0 group-open:rotate-180 transition-transform">▾</span>
                  </summary>
                  <p className="px-5 pb-4 -mt-1 text-text/85 leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
            <p className="text-xs text-muted mt-2">Réponses générées à partir des caractéristiques sourcées de cette fiche.</p>
          </section>
        );
      })()
  );

  const jsonLd = (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(
          productJsonLd(
            m,
            media.find((x) => x.quality === "detoure")?.url ?? null,
            configs.flatMap((c) => c.offers).filter((o) => isFresh(o, today) && o.capacity_status !== "prix_de_depart"),
            siteConfig().url.replace(/\/$/, ""),
          ),
        ).replace(/</g, "\u003c"),
      }}
    />
  );
  const crumbs = <Crumbs items={[{ href: "/catalogue", label: "Catalogue" }, { href: `/catalogue?marque=${m.brand_id}`, label: m.brand_name }, ...(m.series_id ? [{ href: `/catalogue?marque=${m.brand_id}&gamme=${m.series_id}`, label: m.series_name ?? "" }] : []), { label: m.name }]} />;

  if (SHEET_V2.has(id)) {
    const ram = sel?.ram_gb ?? num(specs.ram_gb);
    const tier = num(specs.chip_tier);
    const cm = chipMeasure(specs.chip);
    const tierWord = tier ? ["Usage essentiel", "Polyvalent, sans excès", "Polyvalent", "Haut de gamme", "Très haut de gamme"][tier - 1] : null;
    const eprelH = num(measured.autonomy_h);
    const screen = num(specs.screen_in), hz = num(specs.refresh_hz);
    const secValue = sec.state === "en_cours" ? `Jusqu'${sec.precision === "mois" ? "en" : "au"} ${sec.dateLabel}` : sec.state === "periode_terminee" ? "Terminés" : "Date à confirmer";
    const glance: GlanceItem[] = [
      { icon: "chip", label: "Performances", value: typeof specs.chip === "string" ? specs.chip : "Non communiquée", note: tierWord ? `${tierWord}${cm?.estimated ? " (estimation)" : ""}` : "Niveau non évalué", muted: typeof specs.chip !== "string" },
      { icon: "battery", label: "Autonomie", value: "Non documentée", note: eprelH ? `En usage réel · EPREL : ${hoursLabel(eprelH)} par cycle` : "Aucun test indépendant publié", muted: true },
      { icon: "screen", label: "Écran", value: screen ? `${String(screen).replace(".", ",")}″${hz ? ` · ${hz} Hz` : ""}` : "Non communiqué", note: typeof specs.screen_tech === "string" ? specs.screen_tech : "Taille et fluidité", muted: !screen },
      { icon: "camera", label: "Photographie", value: typeof specs.cameras === "string" ? specs.cameras.replace(/ \+ /g, " + ") : "Non communiquée", note: specs.ois === true ? "Stabilisation optique" : "Configuration des capteurs", muted: typeof specs.cameras !== "string" },
      { icon: "memory", label: "Mémoire", value: [ram ? `${ram} Go` : null, configs.length ? configs.map((c) => storageLabel(c.storage_gb)).join(" / ") : null].filter(Boolean).join(" / ") || "Non communiquée", note: "RAM et stockage" },
      { icon: "shield", label: "Sécurité", value: secValue, note: sec.state === "en_cours" && sec.remainingLabel ? `Correctifs encore ${sec.remainingLabel}` : sec.announcedYears ? `${String(sec.announcedYears).replace(".", ",")} ans annoncés` : "Fin de support à documenter", muted: sec.state !== "en_cours" },
    ];
    const bestCond: "neuf" | "reconditionne" | null = priceNew !== null && (priceRefurb === null || priceNew <= priceRefurb) ? "neuf" : priceRefurb !== null ? "reconditionne" : null;
    const lead = describe({ name: m.name, brand: m.brand_name, form: m.form_factor, segment: segmentOf(specs), releaseLabel: m.release_date ? rel.date : null, specs, storages: configs.map((c) => c.storage_gb), ram }).split(/(?<=\.)\s/)[0];
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 pb-28">
        {jsonLd}
        {crumbs}
        <div className="grid lg:grid-cols-[minmax(0,460px)_1fr] gap-8 lg:gap-12 items-start">
          <div className="lg:sticky lg:top-24"><Gallery name={m.name} media={media} form={m.form_factor} mock={mock3d} /></div>
          <div>
            <p className="eyebrow">{m.brand_name}{m.series_name ? ` · ${m.series_name}` : ""}</p>
            <h1 className="display text-4xl sm:text-6xl mt-2">{m.name}</h1>
            <p className="mt-3 text-lg text-muted max-w-xl">{lead}</p>
            {configs.length > 1 && (
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Capacité">
                {configs.map((c) => (
                  <Link key={c.id} href={`/telephone/${id}?go=${c.storage_gb}`} scroll={false} aria-current={c.id === sel?.id ? "true" : undefined}
                    className={`chip ${c.id === sel?.id ? "!border-text font-semibold" : ""}`}>{storageLabel(c.storage_gb)}</Link>
                ))}
              </div>
            )}
            <div className="mt-6">
              <p className="text-muted">{sel ? storageLabel(sel.storage_gb) : ""}{bestCond ? ` · ${bestCond === "neuf" ? "Neuf" : "Reconditionné"}` : ""}</p>
              {currentBest !== null && bestCond ? (
                <>
                  <p className="display text-5xl mt-1 tabular-nums">{euros(currentBest)}</p>
                  <p className="text-sm text-muted mt-1">{tile(bestCond)[1]}</p>
                </>
              ) : (
                <p className="display text-2xl mt-1 text-muted">Pas d&apos;offre vérifiée récente</p>
              )}
            </div>
            <div className="mt-6 grid gap-3 max-w-lg">
              <MoreSpecsButton target="offres" className="btn btn-primary min-h-[48px] w-full">Voir les offres →</MoreSpecsButton>
              <CompareToggle id={id} name={m.name} className="text-base font-semibold px-4 py-2 min-h-[48px] border rounded-full w-full" />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {sel && <PriceWatchButton configId={sel.id} modelId={id} name={m.name} storage={storageLabel(sel.storage_gb)} storageGb={sel.storage_gb} current={currentBest} />}
              <ShareButton title={`${m.name} sur PickJust`} text={v?.headline} />
            </div>
            {/^import/.test(audit?.fr_kind ?? "") && (
              <p className="mt-4 rounded-2xl border border-line bg-panel p-4 text-sm"><span className="font-semibold">Modèle d&apos;importation.</span> Pas vendu officiellement par la marque en France : vérifie la version globale ou européenne, la garantie et le service après-vente.</p>
            )}
            <p className="text-xs text-muted mt-4">
              {affiliate ? "Certains liens vers les vendeurs sont affiliés, sans effet sur le classement ni sur le prix payé." : "Classement et prix indépendants : PickJust ne touche aucune commission."}{" "}
              <Link href="/classement" className="underline">Comment nous classons</Link>
            </p>
          </div>
        </div>

        <Glance items={glance} />
        <Performance chip={typeof specs.chip === "string" ? specs.chip : null} tier={tier} estimated={!!cm?.estimated} source={cm?.source ?? null} reference={marketReference()} />
        <Battery
          tests={null}
          capacity={num(specs.battery_mah) ? `${fr(num(specs.battery_mah)!)} mAh` : null}
          charge={num(specs.charge_w) ? `${fr(num(specs.charge_w)!)} W` : null}
          cycles={num(specs.eu_battery_cycles) ? `${fr(num(specs.eu_battery_cycles)!)} cycles` : null}
          energyClass={typeof specs.eu_energy_class === "string" ? `Classe ${specs.eu_energy_class}` : null}
          eprelHours={eprelH ? hoursLabel(eprelH) : null}
        />
        {/* Pas de note chiffrée dans l'avis : l'indice de puce reste un niveau (estimé quand aucune mesure n'est publiée). */}
        <Advice pros={(v?.buyIf ?? []).map(noScore(!!cm?.estimated))} cons={(v?.avoidIf ?? []).map(noScore(!!cm?.estimated))} />
        <Indices scores={[]} />

        <div className="mt-12 space-y-3">
          <Fold id="offres" title={`Toutes les offres${sel ? ` en ${storageLabel(sel.storage_gb)}` : ""} et historique des prix`}>
            <p className="text-sm text-muted">Une offre est utilisée si elle a été vérifiée il y a moins de {OFFER_MAX_AGE_DAYS} jours et que son coût total est connu.</p>
            {offersBody}
            {sel && <PriceHistory series={history} storage={storageLabel(sel.storage_gb)} />}
          </Fold>
          <Fold id="tout" title="Caractéristiques techniques détaillées">
            <SpecSheet lines={specLines} footer={<>
              {hiddenSpecs > 0 && <span>{hiddenSpecs} non publiée{hiddenSpecs > 1 ? "s" : ""} par le fabricant</span>}
              {officialSources.length > 0 && <span>Pages officielles : {officialSources.map((o, i) => <span key={o.url}>{i > 0 && ", "}<a href={o.url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{o.name}</a></span>)}</span>}
            </>} />
          </Fold>
          <Fold id="suivi" title="Mises à jour, durabilité, sources et méthodologie">
            <SupportTimeline release={m.release_date} sec={sec} today={today} />
            <div className="mt-6"><SpecSheet lines={followLines} legend={false} footer={support?.source_url ? (
              <span>Source : <a href={support.source_url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{support.source_name}</a>{support.checked_at && <>, vérifiée le {dateFr(support.checked_at)}</>}</span>
            ) : <span>Aucune source publiée pour le suivi de ce modèle.</span>} /></div>
            <p className="text-sm text-muted mt-4"><Link href="/couverture" className="underline">Sources et méthode</Link> · <Link href="/classement" className="underline">Comment nous classons</Link></p>
          </Fold>
          <Fold id="tests" title="Avis des tests publiés">
            <p className="text-sm text-muted">Résumé par PickJust des tests de la presse spécialisée (au moins deux tests pour un verdict). Un avis n&apos;est pas une mesure.</p>
            {testsBody}
          </Fold>
        </div>

        <Alternatives id={id} items={alts} thumbs={thumbnails()} />
        {faqBlock}
        <CompareTray />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 pb-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            productJsonLd(
              m,
              media.find((x) => x.quality === "detoure")?.url ?? null,
              configs.flatMap((c) => c.offers).filter((o) => isFresh(o, today) && o.capacity_status !== "prix_de_depart"),
              siteConfig().url.replace(/\/$/, ""),
            ),
          ).replace(/</g, "\\u003c"),
        }}
      />
      <Crumbs items={[{ href: "/catalogue", label: "Catalogue" }, { href: `/catalogue?marque=${m.brand_id}`, label: m.brand_name }, ...(m.series_id ? [{ href: `/catalogue?marque=${m.brand_id}&gamme=${m.series_id}`, label: m.series_name ?? "" }] : []), { label: m.name }]} />

      <div className="grid lg:grid-cols-[minmax(0,460px)_1fr] gap-8 items-start">
        <div className="lg:sticky lg:top-24">
          <Gallery name={m.name} media={media} form={m.form_factor} mock={mock3d} />
        </div>
        <div>
          <p className="text-sm text-muted uppercase tracking-wider">{m.brand_name}{m.series_name ? ` · ${m.series_name}` : ""}</p>
          <h1 className="display text-4xl sm:text-6xl mt-1">{m.name}</h1>
          {(() => {
            const seg = segmentOf(specs);
            return seg ? (
              <SegmentBadge seg={seg} title="D'après l'indice PickJust de puissance de la puce" />
            ) : null;
          })()}

          <p className="mt-4 text-[0.98rem] leading-relaxed text-text/90 max-w-2xl">
            {describe({
              name: m.name, brand: m.brand_name, form: m.form_factor, segment: segmentOf(specs),
              releaseLabel: m.release_date ? rel.date : null, specs,
              storages: configs.map((c) => c.storage_gb), ram: sel?.ram_gb ?? (typeof specs.ram_gb === "number" ? specs.ram_gb : null),
            })}
          </p>

          {/^import/.test(audit?.fr_kind ?? "") && (
            <aside className="mt-4 rounded-2xl border border-warn/40 bg-warn-soft p-4 text-sm" aria-label="Modèle d'importation">
              <p className="font-semibold text-warn">Modèle d&apos;importation</p>
              <p className="mt-1">
                Pas vendu officiellement par la marque en France, mais disponible sur un site marchand français en version
                européenne/globale (menus en français, Google Play, 5G compatible avec les réseaux français).
                Avant d&apos;acheter : vérifie la mention « version globale » ou « européenne » chez le vendeur, la garantie
                proposée (souvent celle du vendeur, pas du fabricant) et le service après-vente en France.
              </p>
            </aside>
          )}

          {/* Ordinateur : le prix dès le premier écran, juste après la présentation. */}
          <section aria-label={`Prix du ${m.name}`} className="hidden lg:block mt-5 rounded-3xl border border-line bg-panel p-5 [&>*:first-child]:mt-0">
            {priceBlock("d")}
          </section>

          {v && <VerdictBox v={v} />}

          <KeySpecs specs={specs} ram={sel?.ram_gb ?? (typeof specs.ram_gb === "number" ? specs.ram_gb : null)}
            storages={configs.map((c) => c.storage_gb)} selected={sel?.storage_gb || null} scales={scales()} />

          <div className="lg:hidden">{priceBlock("m")}</div>

          <SupportTimeline release={m.release_date} sec={sec} today={today} />
        </div>
      </div>

      <section className="mt-12" aria-labelledby="prix">
        <h2 id="prix" className="display text-3xl">Neuf, reconditionné ou d&apos;occasion {sel && <span className="text-red">· {storageLabel(sel.storage_gb)}</span>}</h2>
        <p className="text-sm text-muted mt-1">Prix pour la capacité sélectionnée uniquement. Une offre est utilisée si elle a été vérifiée il y a moins de {OFFER_MAX_AGE_DAYS} jours et que son coût total est connu.</p>
        {offersBody}
      </section>

      {sel && <PriceHistory series={history} storage={storageLabel(sel.storage_gb)} />}

      <Alternatives id={id} items={alts} thumbs={thumbnails()} />

      <section aria-labelledby="tests" className="mt-12">
        <h2 id="tests" className="display text-2xl sm:text-3xl">Avis des tests</h2>
        <p className="text-sm text-muted mt-1 max-w-3xl">
          Ce qu&apos;en disent les tests publiés par la presse spécialisée, résumé par PickJust (au moins deux tests pour un verdict).
          Un avis de testeur n&apos;est pas une mesure : il complète l&apos;équipement annoncé.
        </p>
        {testsBody}
      </section>

      <details id="tout" className="group mt-12 scroll-mt-20">
        <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer bg-panel rounded-3xl px-5 py-4 flex items-center justify-between gap-4 min-h-[60px] hover:border-text/30">
          <span>
            <span className="display text-xl sm:text-2xl">Toutes les caractéristiques</span>
            <span className="block text-sm text-muted">Écran, photo, batterie, dimensions, mises à jour</span>
          </span>
          <span aria-hidden className="text-red text-2xl group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="pt-6">
          <section aria-labelledby="carac">
            <h2 id="carac" className="display text-2xl sm:text-3xl mb-4">Caractéristiques</h2>
            <SpecSheet
              lines={specLines}
              footer={<>
                {hiddenSpecs > 0 && <span>{hiddenSpecs} non publiée{hiddenSpecs > 1 ? "s" : ""} par le fabricant</span>}
                {officialSources.length > 0 && (
                  <span>
                    Pages officielles :{" "}
                    {officialSources.map((o, i) => (
                      <span key={o.url}>{i > 0 && ", "}<a href={o.url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{o.name}</a></span>
                    ))}
                  </span>
                )}
              </>}
            />
          </section>

          <section aria-labelledby="suivi" className="mt-10">
            <h2 id="suivi" className="display text-2xl sm:text-3xl mb-4">Mises à jour et origine</h2>
            <SpecSheet
              lines={followLines}
              legend={false}
              footer={support?.source_url ? (
                <span>Source : <a href={support.source_url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{support.source_name}</a>{support.checked_at && <>, vérifiée le {dateFr(support.checked_at)}</>}</span>
              ) : <span>Aucune source publiée pour le suivi de ce modèle.</span>}
            />
          </section>

        </div>
      </details>

      {faqBlock}
      <CompareTray />
    </div>
  );
}
