import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";
import { OFFER_MAX_AGE_DAYS } from "@/lib/engine";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Comment nous classons les offres",
  description: "Critères de référencement et de classement des offres, relations avec les vendeurs et rémunération.",
};

// Informations exigées des comparateurs en ligne (Code de la consommation, art. L111-7 et D111-7 à D111-10).
export default function Page() {
  const c = siteConfig();
  return (
    <LegalPage title="Comment nous classons les offres" updated="16 décembre 2026">
      <section>
        <h2>Qui est référencé</h2>
        <ul>
          <li>Les smartphones vendus en France et encore suivis au moins 24 mois par des correctifs de sécurité démontrés (4G et 5G), sauf les marques retirées du site (voir <Link href="/couverture">Sources et couverture</Link>).</li>
          <li>Les offres des vendeurs dont les prix sont relevés automatiquement : Apple, Samsung, Xiaomi et Google (boutiques officielles françaises).</li>
          <li>Aucun vendeur ne paie pour être référencé. Un modèle sans offre reste consultable dans le catalogue.</li>
        </ul>
      </section>
      <section>
        <h2>Critères de classement</h2>
        <ul>
          <li>Seules les offres disponibles, relevées il y a moins de {OFFER_MAX_AGE_DAYS} jours, pour la capacité exacte et dans l&apos;état choisi sont prises en compte.</li>
          <li>« Dans ton budget, frais inclus » : seulement si le coût total (prix, frais obligatoires et livraison) est connu et ne dépasse pas ton budget.</li>
          <li>« Frais à vérifier » : le prix affiché respecte ton budget mais le vendeur ne publie pas tous ses frais.</li>
          <li>L&apos;ordre suit tes priorités : prix le plus bas, photo, autonomie, jeux, usage à une main ou durée de suivi logiciel. Chaque carte explique en une phrase pourquoi le modèle ressort.</li>
          <li>Le classement ne dépend d&apos;aucune rémunération.</li>
        </ul>
      </section>
      <section>
        <h2>Avis en une phrase, alternatives et duels</h2>
        <ul>
          <li>L&apos;avis en une phrase et les listes « Achète-le si / Évite-le si » sont générés à partir des données de la fiche : caractéristiques
            sourcées, dates de fin des correctifs de sécurité et avis de la presse (au moins deux tests concordants). Une donnée inconnue
            n&apos;est jamais présentée comme un défaut.</li>
          <li>Les alternatives comparent le plus bas prix relevé et l&apos;indice PickJust de puissance de la puce, à système d&apos;exploitation
            identique : « moins cher » signifie au moins 15 % moins cher avec une puce de niveau proche ; « un cran au-dessus », au plus 35 % plus
            cher avec une puce nettement plus puissante ; « plus petit », un écran plus petit d&apos;au moins 0,3″.</li>
          <li>Les pages de duel reprennent le comparateur pour deux modèles ; aucune marque ne peut demander ou payer un duel.</li>
        </ul>
      </section>
      <section>
        <h2>Historique et suivi des prix</h2>
        <ul>
          <li>Chaque jour, le prix le plus bas de chaque capacité (neuf et reconditionné) est enregistré à la date de son relevé. Un jour sans
            relevé ne crée aucun point : la courbe n&apos;est jamais complétée par estimation.</li>
          <li>Le repère « plus bas prix relevé » n&apos;apparaît qu&apos;après 14 jours de suivi.</li>
          <li>Le suivi de prix fonctionne sans compte : ton prix cible reste dans ton navigateur et l&apos;alerte s&apos;affiche quand tu reviens sur PickJust.</li>
        </ul>
      </section>
      <section>
        <h2>Relations avec les vendeurs et rémunération</h2>
        <p>
          {c.affiliate
            ? "Certains liens vers les vendeurs sont des liens d'affiliation : PickJust peut percevoir une commission si tu achètes après avoir cliqué. Cette commission n'a aucune influence sur le classement, et le prix payé reste le même."
            : "Les liens vers les vendeurs de smartphones ne rapportent actuellement aucune commission à PickJust."}{" "}
          Pour les eSIM de voyage, PickJust peut recevoir une commission si tu passes par un lien partenaire ou utilises le code PICKJUST chez Simbye. Cela ne change pas le classement.
        </p>
      </section>
      <section>
        <h2>Limites</h2>
        <ul>
          <li>Les caractéristiques sont annoncées par les fabricants ; elles ne sont pas mesurées par PickJust.</li>
          <li>Les prix peuvent changer entre le relevé et ta visite : la date de relevé est affichée sur chaque offre. Vérifie toujours le total chez le vendeur.</li>
        </ul>
      </section>
    </LegalPage>
  );
}
