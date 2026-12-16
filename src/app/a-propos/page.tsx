import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { siteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "À propos", description: "Mission, méthode et indépendance éditoriale de PickJust." };

export default function Page() {
  const c = siteConfig();
  return (
    <LegalPage title="À propos de PickJust" updated="16 décembre 2026">
      <section>
        <h2>Notre mission</h2>
        <p>
          PickJust aide à choisir un smartphone neuf ou reconditionné dans un budget donné, en France, à partir de données
          vérifiables plutôt que d&apos;arguments commerciaux. Le site recommande au plus trois modèles par recherche, et seulement
          ceux dont le prix a été vérifié dans le budget indiqué : s&apos;il n&apos;y en a que deux, nous n&apos;en ajoutons pas un troisième.
        </p>
      </section>
      <section>
        <h2>Notre méthode</h2>
        <ul>
          <li>Prix relevés auprès des boutiques officielles des constructeurs et des vendeurs cités sur chaque offre, avec la date du relevé.</li>
          <li>Caractéristiques issues des fiches officielles des constructeurs, de l&apos;étiquette énergie européenne (base EPREL de la Commission européenne) et du catalogue ouvert Open Icecat ; la source est indiquée pour chaque donnée.</li>
          <li>Mises à jour : les versions majeures du système et les correctifs de sécurité sont présentés séparément, d&apos;après les engagements publiés par les constructeurs.</li>
          <li>Photos : visuels fournis par les fabricants ou photos sous licence libre contrôlées une à une ; l&apos;auteur et la licence sont indiqués sous chaque image.</li>
          <li>Une donnée incertaine n&apos;est jamais présentée comme vérifiée : elle est signalée comme telle ou n&apos;est pas affichée.</li>
        </ul>
        <p>
          Le détail des sources figure sur la page <Link href="/couverture">Sources et méthode</Link> et les règles de classement sur la page{" "}
          <Link href="/classement">Comment nous classons</Link>.
        </p>
      </section>
      <section>
        <h2>Indépendance éditoriale</h2>
        <p>
          Aucun constructeur ni vendeur ne peut payer pour figurer dans les recommandations ou pour y être mieux placé. Le classement
          applique les mêmes règles publiques à tous les modèles.{" "}
          {c.affiliate
            ? "Certains liens vers les vendeurs sont des liens d'affiliation, signalés comme tels : PickJust peut percevoir une commission si tu achètes après avoir cliqué, sans surcoût pour toi. Ces commissions n'influencent ni le classement, ni les avis, ni les alternatives proposées."
            : "Les liens vers les vendeurs de smartphones ne rapportent actuellement aucune commission à PickJust."}{" "}
          Pour les eSIM de voyage, PickJust peut recevoir une commission si tu passes par un lien partenaire ou utilises le code PICKJUST chez Simbye. Cela ne change pas le classement.
        </p>
      </section>
      <section>
        <h2>Éditeur et contact</h2>
        <p>
          Les informations sur l&apos;éditeur et l&apos;hébergeur figurent dans les <Link href="/mentions-legales">mentions légales</Link>.
          Pour signaler une erreur ou poser une question, écris à <a href={`mailto:${c.editor.email}`}>{c.editor.email}</a> (voir la
          page <Link href="/contact">Contact</Link>).
        </p>
      </section>
    </LegalPage>
  );
}
