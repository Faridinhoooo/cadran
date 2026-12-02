// Questions fréquentes d'une fiche : générées uniquement à partir des données sourcées de la fiche.
// Une question sans réponse connue n'est pas affichée (jamais de « non communiqué » déguisé en réponse).
import { specText } from "./format";

export interface Faq { q: string; a: string }

export interface FaqInput {
  name: string;
  brand: string;
  release: string | null; // « 11 mars 2026 », « janvier 2025 », « 2021 »
  specs: Record<string, unknown>;
  net5g: string | null; // « oui » | « non » | null
  priceNew: string | null; // « 699 € chez Boulanger » (offre vérifiée), sinon null
  priceRefurb: string | null;
}

const vowel = (s: string) => /^[aeiouyàâéèêîôû]/i.test(s);
/** « le Galaxy S22+ » / « l'iPhone 13 » */
export const le = (n: string) => (vowel(n) ? `l'${n}` : `le ${n}`);
/** « du Galaxy S22+ » / « de l'iPhone 13 » */
export const du = (n: string) => (vowel(n) ? `de l'${n}` : `du ${n}`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function buildFaq(p: FaqInput): Faq[] {
  const s = p.specs;
  const out: Faq[] = [];
  const N = p.name;

  const prices = [p.priceNew && `neuf à partir de ${p.priceNew}`, p.priceRefurb && `reconditionné à partir de ${p.priceRefurb}`].filter(Boolean);
  out.push({
    q: `Quel est le prix ${du(N)} ?`,
    a: prices.length
      ? `${cap(le(N))} est proposé ${prices.join(", et ")}, d'après les offres vérifiées par PickJust (prix relevés chez le vendeur, susceptibles de changer).`
      : `PickJust n'a pas d'offre vérifiée en ce moment pour ${le(N)}. Les liens de recherche de la fiche permettent de comparer les prix chez les vendeurs.`,
  });

  if (p.release) out.push({ q: `Quelle est la date de sortie ${du(N)} ?`, a: `${cap(le(N))} est sorti ${/^\d{1,2}(?:er)? \S+ \d{4}$/.test(p.release) ? "le" : "en"} ${p.release}.` });

  const w = num(s.weight_g);
  if (w) out.push({ q: `Quel est le poids ${du(N)} ?`, a: `${cap(le(N))} pèse ${specText("weight_g", w)}.` });

  const inch = num(s.screen_in);
  if (inch) {
    const tech = typeof s.screen_tech === "string" && s.screen_tech.length < 25 ? ` ${s.screen_tech}` : "";
    const hz = num(s.refresh_hz);
    out.push({ q: `Quelle est la taille d'écran ${du(N)} ?`, a: `${cap(le(N))} a un écran${tech} de ${specText("screen_in", inch)}${hz ? ` à ${hz} Hz` : ""}.` });
  }

  if (p.net5g === "oui" || s.five_g === true) out.push({ q: `${cap(le(N))} est-il compatible avec la 5G ?`, a: `Oui, ${le(N)} est compatible avec la 5G.` });
  else if (p.net5g === "non" || s.five_g === false) out.push({ q: `${cap(le(N))} est-il compatible avec la 5G ?`, a: `Non, ${le(N)} ne prend en charge que la 4G.` });

  if (typeof s.cameras === "string") {
    const n = s.cameras.match(/\d+(?:,\d+)? ?(?:Mpx|MP)/gi)?.length ?? 0;
    const zoom = num(s.optical_zoom);
    if (n) out.push({
      q: `Combien d'appareils photo a ${le(N)} ?`,
      a: `${cap(le(N))} a ${n === 1 ? "un appareil photo" : `${n} appareils photo`} à l'arrière : ${s.cameras}.${zoom && zoom > 1 ? ` Zoom optique ${specText("optical_zoom", zoom)}.` : zoom === 1 ? " Pas de téléobjectif." : ""}`,
    });
  }

  const mah = num(s.battery_mah);
  if (mah) {
    const watt = num(s.charge_w);
    out.push({ q: `Quelle est la batterie ${du(N)} ?`, a: `${cap(le(N))} a une batterie de ${mah.toLocaleString("fr-FR")} mAh${watt ? `, rechargeable jusqu'à ${watt} W en filaire` : ""}.` });
  }

  if (typeof s.chip === "string") out.push({ q: `Quel processeur équipe ${le(N)} ?`, a: `${cap(le(N))} est équipé de la puce ${s.chip}.` });

  return out;
}
