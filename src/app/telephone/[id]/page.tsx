import { IconExternal, IconNext } from "@/components/Icons";
import { VideoDetails } from "@/components/VideoDetails";
import { evidence as phoneEvidence } from "@/lib/duelEvidence";
import { esimDevices } from "@/lib/queries";
import { testNotes } from "@/lib/test-notes";
import { testFlaws } from "@/lib/test-flaws";
import { aspectPhrase } from "@/lib/reviews";
import {CurrentPhone, Favorite} from "@/components/StudioControls";
import {allModels} from "@/lib/queries";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ASPECTS, verdictLabel } from "@/lib/reviews";
import { era, eraNote } from "@/lib/duelContext";
import { elide } from "@/lib/elide";
import { skinFor } from "@/lib/skins";
import { DATED_LABELS, type DatedPrice } from "@/lib/dated-prices";
import { datedFor } from "@/lib/queries";
import { auditFor, pressReviewsFor, configsFor, getBrand, getModel, marketFor, mediaFor, specsFor, specMap, displaySupportFor, supportCommitmentSourceFor, type OfferRow, type SpecRow } from "@/lib/queries";
import { isFresh, OFFER_MAX_AGE_DAYS, offerTotal, shownPrice } from "@/lib/engine";
import { priceStatus } from "@/lib/price";
import { PriceTag } from "@/components/PriceTag";
import { NR, dateFr, dateTimeFr, euros, releaseLabel, sourceLabel, specText, storageLabel } from "@/lib/format";
import { securityDeadline, untilPhrase, upgradesDeadline } from "@/lib/support";
import { Gallery } from "@/components/Gallery";
import { ShopLinks, UsedLinks } from "@/components/ShopLinks";
import { swatches } from "@/lib/colors";
import { cameraLayout } from "@/lib/camera-layout";
import { drawingGeometry, phoneShape } from "@/lib/phone-shape";
import { describe } from "@/components/KeySpecs";
import { MoreSpecsButton } from "@/components/MoreSpecsButton";
import { segmentOf } from "@/lib/chips";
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
import { Alternatives, SupportTimeline } from "@/components/Insights";
import { PriceWatchButton } from "@/components/PriceWatch";
import { ShareButton } from "@/components/ShareButton";
import { thumbnails } from "@/lib/queries";
import { Advice, Battery, Fold, Glance, Indices, Performance, tierWord, type GlanceItem } from "@/components/Sheet";
import { chipMeasure } from "@/lib/chip-measure";

const hoursLabel = (h: number) => { const H = Math.floor(h), M = Math.round((h - H) * 60); return M ? `${H} h ${String(M).padStart(2, "0")}` : `${H} h`; };
/** Autonomie en un coup d'œil : avis des tests d'abord, sinon l'étiquette énergie UE, sinon la capacité (jamais présentée comme une mesure). */
function autonomyGlance(rev: { verdict: "tres_bon" | "correct" | "faible" | "partage"; count: number } | undefined, eprel: number | null, mah: number | null): GlanceItem {
  const base = { icon: "battery" as const, target: "autonomie", label: "Autonomie" };
  const cap = mah ? ` · ${mah.toLocaleString("fr-FR")} mAh` : "";
  if (rev) {
    const value = { tres_bon: "Très bonne", correct: "Correcte", faible: "Faible", partage: "Avis partagés" }[rev.verdict];
    return { ...base, value, note: `Selon ${rev.count} test${rev.count > 1 ? "s" : ""} de la presse${cap}` };
  }
  if (eprel) return { ...base, value: `${hoursLabel(eprel)} par charge`, note: `Étiquette énergie européenne${cap}` };
  if (mah) return { ...base, value: `${mah.toLocaleString("fr-FR")} mAh`, note: "Capacité annoncée, pas encore testée" };
  return { ...base, value: "Non communiquée", note: "Aucun test ni capacité publiés", muted: true };
}
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fr = (n: number) => n.toLocaleString("fr-FR");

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
  { title: "Écran", keys: [["screen_in", "Diagonale"], ["screen_tech", "Technologie"], ["ltpo", "LTPO (fréquence adaptative)"], ["resolution", "Résolution"], ["ppi", "Densité de pixels"], ["refresh_hz", "Fréquence"], ["peak_nits", "Luminosité maximale"], ["hdr", "HDR"], ["glass", "Verre de protection"]] },
  { title: "Format", keys: [["height_mm", "Hauteur"], ["width_mm", "Largeur"], ["thickness_mm", "Épaisseur"], ["weight_g", "Poids"], ["weight_variants", "Poids selon la finition"]] },
  { title: "Performances", keys: [["chip", "Processeur"], ["cpu", "Cœurs et fréquence"], ["chip_node", "Gravure de la puce"], ["gpu", "Puce graphique"], ["ram_gb", "Mémoire vive (RAM)"], ["ram_type", "Type de mémoire vive"], ["storage", "Stockage"], ["storage_ufs", "Type de stockage"], ["ram_configs", "Mémoire vive / stockage"], ["expandable", "Extension microSD"]] },
  { title: "Photo et vidéo", keys: [["photo_partner", "Partenaire photo"], ["cameras", "Appareils photo arrière"], ["ois", "Stabilisation optique"], ["optical_zoom", "Zoom optique"], ["video", "Principaux modes vidéo"], ["front_camera", "Caméra avant"], ["front_video", "Vidéo avant"]] },
  { title: "Batterie", keys: [["battery_mah", "Capacité"], ["battery_variants", "Capacité selon la version"], ["autonomy_h", "Autonomie (étiquette énergie UE)"], ["eu_battery_cycles", "Cycles de charge (étiquette UE)"], ["charge_w", "Puissance de charge filaire"], ["fast_charge", "Charge rapide (mesure du fabricant)"], ["charge_measured", "Charge filaire mesurée (essai indépendant)"], ["wireless", "Recharge sans fil"], ["wireless_w", "Puissance de recharge sans fil"], ["reverse_wireless", "Recharge sans fil inversée"]] },
  { title: "Connectivité et durabilité", keys: [["five_g", "5G"], ["esim", "eSIM"], ["dual_sim", "Double SIM"], ["sim_config", "Cartes SIM"], ["wifi", "Wi-Fi"], ["bluetooth", "Bluetooth"], ["nfc", "NFC"], ["jack", "Prise jack 3,5 mm"], ["ip", "Indice de protection"], ["eu_repairability", "Réparabilité (étiquette UE)"], ["eu_drop_class", "Résistance aux chutes (étiquette UE)"], ["eu_update_years", "Mises à jour logicielles (engagement UE)"], ["policy", "Politique de mises à jour"]] },
];

/** Lignes affichées seulement si renseignées (relevés récents, pas encore couverts pour tous les modèles). */
const OPTIONAL_KEYS = new Set(["gpu", "dual_sim", "ltpo", "ppi", "peak_nits", "hdr", "glass", "cpu", "chip_node", "ram_type", "storage_ufs", "photo_partner", "wireless_w", "reverse_wireless", "sim_config", "wifi", "bluetooth", "jack", "weight_variants", "battery_variants", "ram_configs", "front_camera", "front_video", "fast_charge", "charge_measured"]);

function bestBy(offers: OfferRow[], cond: string, today: Date) {
  const fresh = offers.filter((o) => o.condition === cond && isFresh(o, today));
  const withTotal = fresh.filter((o) => offerTotal(o) !== null).sort((a, b) => offerTotal(a)! - offerTotal(b)!);
  return { best: withTotal[0] ?? null, unknownTotal: fresh.filter((o) => offerTotal(o) === null), stale: offers.filter((o) => o.condition === cond && !isFresh(o, today)) };
}

/** Prix daté (> 3 j, ≤ 30 j) : date, montant et avertissement ensemble ; lien de vérification, jamais d'achat. */
function DatedLine({ d }: { d: DatedPrice }) {
  return (
    <div data-price-kind="date">
      <p className="font-semibold">{DATED_LABELS.lastSeen(dateFr(d.observedAt), euros(d.amount))}</p>
      <p className="text-warn font-semibold text-sm">{DATED_LABELS.verify}</p>
      <p className="text-xs text-muted">Relevé chez {d.seller}. Non utilisé pour le suivi des prix ni pour les alertes de baisse.</p>
      <a href={d.url} className="btn btn-ghost min-h-[44px] text-sm mt-2 self-start" target="_blank" rel={offerRel()}>{DATED_LABELS.button}<span className="sr-only"> chez {d.seller}, nouvel onglet</span></a>
    </div>
  );
}

function OfferBlock({ title, offers, cond, today, dated = null }: { title: string; offers: OfferRow[]; cond: "neuf" | "reconditionne"; today: Date; dated?: DatedPrice | null }) {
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
          ) : dated ? <DatedLine d={dated} /> : (
            <p className="text-warn font-semibold">{DATED_LABELS.unknown} <span className="block text-sm text-muted font-normal">Aucun prix exploitable : le dernier relevé a plus de 30 jours, il est incomplet ou l&apos;offre n&apos;est plus en vente.</span></p>
          );
        })()
      ) : dated ? <DatedLine d={dated} /> : (
        <p className="text-muted">{DATED_LABELS.unknown} : aucune offre relevée pour cette capacité.</p>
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
  const shape = phoneShape(m.id, cameraLayout(m.id));
  const sw = swatches(specs.colors);
  const layout3d = shape.camera;
  const mock3d = { shape, name: m.name, ...drawingGeometry(shape, specs, m.form_factor), form: m.form_factor, lenses: layout3d.rings ?? (typeof specs.cameras === "string" ? (specs.cameras.match(/\d+ ?(?:Mpx|MP)/gi)?.length || 1) : (layout3d.lenses ?? 2)), swatches: sw.list, officialColors: sw.official, layout: layout3d };
  // Échéance de sécurité alignée sur celle qui a autorisé la publication (même date, même source).
  const support = displaySupportFor(id);
  const policySource = support?.upgrade_commitment ? supportCommitmentSourceFor(id, support.upgrade_commitment) : undefined;
  const audit = auditFor(id);
  const press = pressReviewsFor(id);
  const pressEra = era(id, m.release_date);
  const supported = specs.esim === true && esimDevices().some(d => d.id===id && d.verified && d.value===true);
  const notes = testNotes(id,["photo","video","jeux"]);
  const evidence = ASPECTS.filter(a => (press[a]?.count ?? 0)>=2);
  const strengths = evidence.filter(a=>press[a]?.verdict==="tres_bon");
  const limits = evidence.filter(a=>press[a]?.verdict==="faible" || press[a]?.verdict==="partage");
  const configs = configsFor(id);
  const media = mediaFor(id);
  const sel = configs.find((c) => String(c.storage_gb) === go) ?? configs.find((c) => c.offers.some((o) => isFresh(o, today))) ?? configs[0];
  const offers = sel?.offers ?? [];
  const market = sel ? marketFor(sel.id, today) : null;
  const sec = securityDeadline(support, today);
  const upg = upgradesDeadline(support, today);
  const rel = releaseLabel(m);
  const releaseUrl = m.release_source?.match(/ — (https?:\/\/[^\s]+)$/)?.[1] ?? null;
  const officialSources = [...new Map(specRows.filter((r) => r.level === "officiel" && r.source_url).map((r) => [r.source_url!, { url: r.source_url!, name: r.source_name, checked: r.checked_at ?? "" }])).values()];
  // Tuile de prix : coût total confirmé, sinon prix affiché hors frais, sinon « Prix à actualiser ».
  const tile = (cond: "neuf" | "reconditionne"): [string | null, string | null] => {
    const b = bestBy(offers, cond, today);
    if (b.best) { const p = priceStatus(b.best); return [euros(p.amount), `${b.best.seller} · ${p.label}`]; }
    const u = [...b.unknownTotal].sort((x, y) => shownPrice(x) - shownPrice(y))[0];
    if (u) { const p = priceStatus(u); return [euros(p.amount), `${u.seller} · ${p.label}`]; }
    const d = sel ? datedFor(sel.id, cond, today) : null;
    if (d) return [euros(d.amount), `${DATED_LABELS.lastSeen(dateFr(d.observedAt), euros(d.amount)).replace(/ : .*$/, "")} · ${DATED_LABELS.verify}`];
    if (b.stale.length) return [null, DATED_LABELS.unknown];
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
  // Prix daté (≤ 30 jours) montré en tête quand aucune offre n'est vérifiée : jamais utilisé pour le suivi ni les alertes.
  const heroDated = currentBest === null && sel ? (datedFor(sel.id, "neuf", today) ?? datedFor(sel.id, "reconditionne", today)) : null;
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
    // « Aucun indice IP déclaré » (champ ip_aucun) se distingue d'un indice inconnu ; le champ ip reste vide.
    if (key === "ip" && !specRow("ip", "annonce") && specs.ip_aucun === true) {
      const n = specRow("ip_aucun", "annonce");
      return { value: "Aucun indice IP déclaré", kind: "annonce", level: n?.level ?? "editorial", url: n?.source_url ?? null, checked: n?.checked_at ?? null };
    }
    if (key === "storage") {
      if (!configs.length) return none;
      const off = specRow("storage", "annonce") ?? specRow("ram_configs", "annonce") ?? specRow("height_mm", "annonce");
      return { value: configs.map((c) => storageLabel(c.storage_gb)).join(" / "), kind: "annonce", level: off?.level ?? "editorial", url: off?.source_url ?? null, checked: off?.checked_at ?? null };
    }
    if (key === "policy")
      return support?.upgrade_commitment ? { value: support.upgrade_commitment, kind: "annonce", level: policySource?.level ?? support.level ?? "communautaire", url: policySource?.source_url ?? support.policy_url, checked: policySource?.checked_at ?? support.checked_at } : none;
    if (key in measured) {
      const r = specRow(key, "mesure")!;
      return { value: specText(key, measured[key]), kind: "mesure", level: r.level, url: r.source_url, checked: r.checked_at };
    }
    if (key === "ram_gb" && sel?.ram_gb && !(key in specs)) {
      const configSource = specRow("ram_configs", "annonce");
      return { value: specText("ram_gb", sel.ram_gb), kind: "annonce", level: configSource?.level ?? "editorial", url: configSource?.source_url ?? null, checked: configSource?.checked_at ?? null };
    }
    const r = specRow(key, "annonce");
    // Fréquence : maximum des réglages, et celui d'un mode jeu dédié quand le fabricant le publie à part.
    const extra = key === "refresh_hz" && specs.refresh_game_hz ? ` (${specText(key, specs.refresh_game_hz)} en mode jeu)` : "";
    return r ? { value: specText(key, specs[key]) + extra, kind: "annonce", level: r.level, url: r.source_url, checked: r.checked_at } : none;
  };

  const specValues = GROUPS.flatMap((g) => g.keys).map(([k, label]) => ({ key: k, label, r: row(k) }));
  // Lignes ajoutées seulement quand une source les documente : leur absence n'est pas une donnée « non publiée ».
  const hiddenSpecs = specValues.filter((x) => !x.r.kind && !OPTIONAL_KEYS.has(x.key) && !(x.key === "charge_w" && measured.charge_measured) && !(x.key === "battery_mah" && specs.battery_variants) && !(x.key === "weight_g" && specs.weight_variants)).length;
  const launch = specRow("os_initial", "annonce");
  const specLines: SpecLine[] = [
    { label: "Marque", value: m.brand_name, level: null, url: null },
    ...(m.series_name ? [{ label: "Gamme", value: m.series_name, level: null, url: null }] : []),
    ...(m.release_date ? [{ label: "Sortie", value: rel.date, level: m.release_level ?? "editorial", url: releaseUrl }] : []),
    ...(support?.os_launch ? [{ label: "Système au lancement", value: support.os_launch, level: support.level ?? "communautaire", url: support.source_url ?? null }]
      : launch && typeof specs.os_initial === "string" ? [{ label: "Système au lancement", value: specs.os_initial, level: launch.level, url: launch.source_url }] : []),
    ...(typeof specs.os_skin === "string" ? [{ label: "Interface (surcouche)", value: specs.os_skin, level: specRow("os_skin", "annonce")?.level ?? "editorial", url: specRow("os_skin", "annonce")?.source_url ?? null }]
      : skinFor(m.brand_id, m.name) ? [{ label: "Interface (surcouche)", value: skinFor(m.brand_id, m.name)!, level: null, url: null }] : []),
    ...specValues.filter((x) => x.r.kind).map((x) => ({ label: x.label, value: String(x.r.value), level: x.r.level ?? "editorial", url: x.r.url, measured: x.r.kind === "mesure" })),
  ];

  const followLines: SpecLine[] = [
    {
      label: "Mises à jour Android / iOS",
      value: upg.state === "inconnue"
        ? (sec.atLeast && sec.state === "en_cours" ? `Nombre de versions non publié par le fabricant · mises à jour de fonctionnalités du système dues ${untilPhrase(sec)} (durée UE, EPREL)` : "Fin non annoncée")
        : upg.state === "periode_terminee" ? "Terminées"
        : `${upg.precision === "mois" ? "Jusqu'en" : "Jusqu'au"} ${upg.dateLabel}`,
      level: upg.state === "inconnue" ? (sec.atLeast && sec.state === "en_cours" ? "officiel" : null) : support?.level ?? "communautaire",
      url: upg.state === "inconnue" && sec.atLeast ? support?.security_source_url ?? null : support?.source_url ?? null,
    },
    {
      label: "Correctifs de sécurité",
      value: sec.state === "inconnue" ? (sec.ongoing ? `En cours · ${sec.ongoing.label} (${sec.ongoing.when}) · ${sec.ongoing.maker} ne publie pas de date de fin` : sec.announcedYears ? `${String(sec.announcedYears).replace(".", ",")} ans annoncés · date de départ non publiée, temps restant à vérifier` : "Fin non annoncée")
        : sec.state === "periode_terminee" ? "Terminés"
        : untilPhrase(sec, true),
      level: sec.state === "inconnue" && !sec.announcedYears && !sec.ongoing ? null : support?.security_level ?? support?.level ?? "communautaire", url: support?.security_level ? support.security_source_url ?? null : support?.source_url ?? null,
    },
    { label: "Sortie", value: m.release_date ? rel.date : "Non communiquée", level: m.release_date ? m.release_level ?? "editorial" : null, url: releaseUrl },
    // Deux preuves distinctes de la date de sortie : réseau 5G de la variante, proposition en France depuis 2023.
    { label: "Réseau mobile", value: audit?.net5g === "oui" ? `5G (vérifié le ${audit.net5g_checked ? dateFr(audit.net5g_checked) : "—"})` : audit?.net5g === "non" ? "4G uniquement" : NR, level: audit?.net5g === "oui" ? "officiel" : null, url: audit?.net5g_url ?? null },
    { label: "Proposé en France", value: audit?.fr_kind ? `${audit.fr_kind}${audit.fr_date ? `, preuve du ${dateFr(audit.fr_date)}` : ""}` : NR, level: /^boutique officielle|ANFR/.test(audit?.fr_kind ?? "") ? "officiel" : null, url: audit?.fr_url ?? null },
    ...(audit?.model_code ? [{ label: "Code modèle", value: audit.model_code, level: null, url: null }] : []),
    { label: "Origine de la marque", value: brand.origin_country ?? NR, level: null, url: brand.source_url ?? null },
  ];


  const usedSearch = (
    <div className="mt-4">
      <UsedLinks brand={m.brand_name} name={m.name} storageGb={sel?.storage_gb || null} emphasis={currentBest === null} />
    </div>
  );
  const offersBody = (
    <>
        {currentBest === null && usedSearch}
        <div className="grid md:grid-cols-3 gap-4 mt-4">
            {(currentBest !== null || offers.some(o => o.condition === "neuf")) && <OfferBlock title="Neuf" offers={offers} cond="neuf" today={today} dated={sel ? datedFor(sel.id, "neuf", today) : null} />}
            {(currentBest !== null || offers.some(o => o.condition === "reconditionne")) && <OfferBlock title="Reconditionné professionnel" offers={offers} cond="reconditionne" today={today} dated={sel ? datedFor(sel.id, "reconditionne", today) : null} />}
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
          {currentBest !== null && usedSearch}
          <div className="mt-4">
            <ShopLinks brand={m.brand_name} name={m.name} storageGb={sel?.storage_gb || null}
              title={currentBest !== null ? "Comparer les prix ailleurs" : "Voir les prix chez les vendeurs"} />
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
          ) : null}
        {ASPECTS.some((a) => press[a]) && pressEra && (
          <p className="text-sm text-muted mt-3">
            {elide(eraNote(m.name, pressEra, "en photo et en vidéo", pressEra.top || press.photo?.verdict === "tres_bon" || press.video?.verdict === "tres_bon"))}
          </p>
        )}
        {ASPECTS.some((a) => press[a]) ? null : (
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

  const ram = sel?.ram_gb ?? num(specs.ram_gb);
  const tier = num(specs.chip_tier);
  const cm = chipMeasure(specs.chip);
  const chipName = typeof specs.chip === "string" ? specs.chip : null;
  const testsListed = !!press.autonomie;
  const eprelH = num(measured.autonomy_h);
  const screen = num(specs.screen_in), hz = num(specs.refresh_hz);
  const secValue = sec.state === "en_cours" ? untilPhrase(sec, true) : sec.state === "periode_terminee" ? "Terminés" : sec.ongoing ? "En cours" : "Date à confirmer";
  const glance: GlanceItem[] = [
    { icon: "chip", target: "perf", label: "Performances", value: typeof specs.chip === "string" ? specs.chip : "Non communiquée", note: tier ? tierWord(tier, !!cm?.estimated) : "Niveau non évalué", muted: typeof specs.chip !== "string" },
    autonomyGlance(press.autonomie, eprelH, num(specs.battery_mah)),
    { icon: "screen", target: "tout", row: "Diagonale", label: "Écran", value: screen ? `${String(screen).replace(".", ",")}″${hz ? ` · ${hz} Hz` : ""}` : "Non communiqué", note: typeof specs.screen_tech === "string" ? specs.screen_tech : "Taille et fluidité", muted: !screen },
    { icon: "camera", target: "tout", row: "Appareils photo arrière", label: "Photographie", value: typeof specs.cameras === "string" ? specs.cameras.replace(/ \+ /g, " + ") : "Non communiquée", note: specs.ois === true ? "Stabilisation optique" : "Configuration des capteurs", muted: typeof specs.cameras !== "string" },
    { icon: "memory", target: "tout", row: "Mémoire vive (RAM)", label: "Mémoire", value: [ram ? `${ram} Go` : null, configs.length ? configs.map((c) => storageLabel(c.storage_gb)).join(" / ") : null].filter(Boolean).join(" / ") || "Non communiquée", note: "RAM et stockage" },
    { icon: "shield", target: "suivi", row: "Correctifs de sécurité", label: "Sécurité", value: secValue, note: sec.state === "en_cours" && sec.remainingLabel ? `Correctifs encore ${sec.remainingLabel}` : sec.ongoing ? sec.ongoing.short : sec.announcedYears ? `${String(sec.announcedYears).replace(".", ",")} ans annoncés` : "Fin de support à documenter", muted: sec.state !== "en_cours" && !sec.ongoing },
  ];
  const bestCond: "neuf" | "reconditionne" | null = priceNew !== null && (priceRefurb === null || priceNew <= priceRefurb) ? "neuf" : priceRefurb !== null ? "reconditionne" : null;
  const lead = describe({ name: m.name, brand: m.brand_name, form: m.form_factor, segment: segmentOf(specs), releaseLabel: m.release_date ? rel.date : null, specs, storages: configs.map((c) => c.storage_gb), ram }).split(/(?<=\.)\s/)[0];
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 pb-28">
      {jsonLd}
      {crumbs}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,492px)_minmax(0,1fr)] [&>*]:min-w-0 gap-8 lg:gap-12 items-start">
        <div className="lg:sticky lg:top-24"><Gallery name={m.name} media={media} form={m.form_factor} mock={mock3d} brandId={m.brand_id} seed={m.id} /><CurrentPhone target={m.id} options={allModels().map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,"fr"))}/></div>
        <div>
          <p className="text-sm font-medium text-muted">{m.brand_name}{m.series_name ? ` · ${m.series_name}` : ""}</p>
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
            ) : heroDated ? (
              <div data-price-kind="date">
                <p className="display text-4xl mt-1 tabular-nums">{euros(heroDated.amount)}</p>
                <p className="text-sm text-muted mt-1">{DATED_LABELS.lastSeenDate(dateFr(heroDated.observedAt))} · {heroDated.condition === "neuf" ? "Neuf" : "Reconditionné"}</p>
                <p className="text-sm font-semibold text-warn mt-0.5">{DATED_LABELS.verify}</p>
              </div>
            ) : (
              <p className="display text-2xl mt-1 text-muted">Pas d&apos;offre vérifiée récente</p>
            )}
          </div>
          <div className="mt-6 grid gap-3 max-w-lg">
            <MoreSpecsButton target={currentBest === null && !heroDated ? "occasion-liens" : "offres"} className="btn btn-primary min-h-[48px] w-full">Voir les offres <IconNext /></MoreSpecsButton>
            <Favorite id={id} name={m.name}/>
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
            {affiliate ? "Certains liens vers les vendeurs sont affiliés, sans effet sur le classement ni sur le prix payé." : "Classement et prix indépendants : PickJust ne touche aucune commission sur ces offres de smartphones."}{" "}
            <Link href="/classement" className="underline">Comment nous classons</Link>
          </p>
        </div>
      </div>

      <Glance items={glance} />
      <Performance chip={typeof specs.chip === "string" ? specs.chip : null} tier={tier} estimated={!!cm?.estimated} />
      <Battery
        tests={null}
        testsListed={testsListed}
        capacity={num(specs.battery_mah) ? `${fr(num(specs.battery_mah)!)} mAh` : null}
        charge={num(specs.charge_w) ? `${fr(num(specs.charge_w)!)} W` : null}
        cycles={num(specs.eu_battery_cycles) ? `${fr(num(specs.eu_battery_cycles)!)} cycles` : null}
        energyClass={typeof specs.eu_energy_class === "string" ? `Classe ${specs.eu_energy_class}` : null}
        eprelHours={eprelH ? hoursLabel(eprelH) : null}
      />
      {/* Puce sans mesure publiée : aucun argument de puissance tiré d'une estimation. */}
      <Advice pros={(v?.buyIf ?? []).filter((x) => !(cm?.estimated && chipName && x.includes(chipName)))} cons={v?.avoidIf ?? []} flaws={testFlaws(id)} />
      {(evidence.length>0 || notes.length>0) && <section className="pj-card mt-6 p-6 space-y-3">
        <h2 className="display text-2xl">L’avis PickJust</h2>
        <p>{strengths.length ? "À privilégier pour "+strengths.map(a=>a==="video"?"la vidéo":a==="photo"?"la photo":"l’autonomie").join(" et ")+"."
          : "Les tests disponibles ne font pas ressortir de point fort décisif."}</p>
        {limits.length>0 && <p><b>À surveiller · </b>{limits.map(a=>aspectPhrase(a,press[a]!.verdict)).join(" · ")}</p>}
        {notes.map(n=><p key={n.topic}>{n.text} <a className="underline" href={n.url}>{n.source} <IconExternal /></a></p>)}
        <details><summary className="cursor-pointer text-sm">Synthèse des tests et sources</summary>
          {evidence.map(a=><p key={a} className="mt-2 text-sm">{aspectPhrase(a,press[a]!.verdict)} · {press[a]!.sources.map(r=><a key={r.url} href={r.url} className="underline mr-2">{r.source}</a>)}</p>)}
        </details>
      </section>}
      {supported && <Link href="/esim" className="block mt-5 rounded-3xl bg-gradient-to-br from-slate-950 to-indigo-900 text-white p-6">
        <span className="text-xs text-blue-200">Offre partenaire · Simbye</span>
        <strong className="block text-xl my-2">Ce modèle accepte l’eSIM</strong>
        Vérifie la référence avant ton départ. −15 % sur les eSIM avec le code PICKJUST.
        <span className="block mt-3 font-semibold">Comparer les forfaits de voyage <IconNext /></span>
      </Link>}
      <Indices scores={[]} />
      {sel && <PriceHistory series={history} storage={storageLabel(sel.storage_gb)} />}

      <div className="mt-12 space-y-3">
        <Fold id="offres" title={`Toutes les offres${sel ? ` en ${storageLabel(sel.storage_gb)}` : ""}`}>
          <p className="text-sm text-muted">Une offre est utilisée si elle a été vérifiée il y a moins de {OFFER_MAX_AGE_DAYS} jours et que son coût total est connu.</p>
          {offersBody}

        </Fold>
        <Fold id="tout" title="Caractéristiques techniques détaillées">
          <SpecSheet lines={specLines} footer={<>
            {hiddenSpecs > 0 && <span>{hiddenSpecs} non publiée{hiddenSpecs > 1 ? "s" : ""} par le fabricant</span>}
            {officialSources.length > 0 && <span>Pages officielles : {officialSources.map((o, i) => <span key={o.url}>{i > 0 && ", "}<a href={o.url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{o.name}</a></span>)}</span>}
          </>} />
        </Fold>
        <Fold id="suivi" title="Mises à jour, durabilité, sources et méthodologie">
          <SupportTimeline release={m.release_date} sec={sec} today={today} />
          <div className="mt-6"><SpecSheet lines={followLines} legend={false} footer={support?.source_url || support?.security_source_name ? (
            <span className="grid gap-1">
              {support.source_url && <span>Source{support.security_level ? " (mises à jour du système)" : ""} : <a href={support.source_url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{support.source_name}</a>{support.checked_at && <>, vérifiée le {dateFr(support.checked_at)}</>}</span>}
              {support.security_source_name && <span>Source (correctifs de sécurité, minimum garanti) : {support.security_source_url ? <a href={support.security_source_url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{support.security_source_name}</a> : support.security_source_name}</span>}
              {support.security_other && <span>Autre périmètre, non retenu pour l&apos;Union européenne : correctifs jusqu&apos;au {dateFr(support.security_other.end)} selon {support.security_other.url ? <a href={support.security_other.url} className="underline underline-offset-2 hover:text-text" target="_blank" rel="noopener noreferrer">{support.security_other.source}</a> : support.security_other.source}</span>}
            </span>
          ) : <span>Aucune source publiée pour le suivi de ce modèle.</span>} /></div>
          <p className="text-sm text-muted mt-4"><Link href="/couverture" className="underline">Sources et méthode</Link> · <Link href="/classement" className="underline">Comment nous classons</Link></p>
        </Fold>
        <Fold id="video" title="Filmer au quotidien">
          <VideoDetails data={phoneEvidence(m.id, undefined)} />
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
