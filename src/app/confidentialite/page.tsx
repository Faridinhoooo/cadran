import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { MISSING, siteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confidentialité et cookies", description: "Données traitées par PickJust : aucun compte, aucun cookie de suivi." };

export default function Page() {
  const c = siteConfig();
  return (
    <LegalPage title="Confidentialité et cookies" updated="14 décembre 2026">
      <section>
        <h2>En bref</h2>
        <ul>
          <li>Aucun compte, aucune inscription, aucun formulaire de données personnelles.</li>
          <li>Aucun cookie publicitaire. Avec ton accord, Vercel Web Analytics et Google Analytics mesurent les visites et les pages vues. Google Analytics utilise des cookies configurés pour six mois. Tu peux refuser ou retirer ton accord en bas de page. Les statistiques agrégées de fréquentation peuvent être publiées sur Similarweb pour présenter notre audience aux partenaires. PickJust retire les paramètres de l’adresse de la page avant envoi. Ton choix est conservé dans ce navigateur et modifiable en bas de page. <a href="https://vercel.com/docs/analytics/privacy-policy" className="underline">Données traitées par Vercel</a> · <a href="https://policies.google.com/privacy?hl=fr" className="underline">Confidentialité Google</a></li>
          <li>Tes réponses au questionnaire restent dans ton navigateur et dans l&apos;adresse de la page de résultats.</li>
        </ul>
      </section>
      <section>
        <h2>Ce qui est enregistré dans ton navigateur</h2>
        <ul>
          <li><strong>Questionnaire</strong> (stockage de session) : tes réponses en cours, pour revenir en arrière sans les perdre. Effacé à la fermeture de l&apos;onglet.</li>
          <li><strong>Favoris</strong> Les noms et identifiants des modèles enregistrés restent dans ce navigateur. Pour les retirer, ouvre « Mes favoris » dans le catalogue et touche le cœur.</li>
          <li><strong>Comparateur</strong> (stockage local) : la liste des téléphones à comparer. Tu peux la vider avec le bouton « Vider ».</li>
          <li><strong>Suivis de prix</strong> (stockage local) : les téléphones dont tu surveilles le prix et ton prix cible. La page « Mes suivis »
            télécharge la liste complète des prix actuels et fait la comparaison sur ton appareil : tes suivis ne sont jamais envoyés. Tu peux
            retirer chaque suivi avec « Ne plus suivre ».</li>
        </ul>
        <p>Ces éléments sont strictement nécessaires au service que tu demandes ; ils ne sont jamais transmis à nos serveurs ni à des tiers.</p>
      </section>
      <section>
        <h2>Journaux techniques</h2>
        <p>
          Comme tout site, l&apos;hébergeur conserve des journaux techniques (adresse IP, page demandée, date) pour la sécurité et le bon
          fonctionnement du service, pendant une durée limitée. Ils ne servent à aucun profilage.
        </p>
      </section>
      <section>
        <h2>Contenus de tiers</h2>
        <p>
          Certaines photos produit sont chargées depuis Wikimedia Commons ou Icecat : ces services reçoivent alors ton adresse IP, comme
          pour toute image publiée sur le web. Les liens « Voir l&apos;offre » ou « Vérifier chez le vendeur » t&apos;emmènent sur le site du
          vendeur, qui applique sa propre politique de confidentialité.
          {c.affiliate && " Certains de ces liens sont des liens d'affiliation : le vendeur peut alors savoir que tu viens de PickJust."}
        </p>
      </section>
      <section>
        <h2>Tes droits</h2>
        <p>
          Pour toute question sur tes données ou pour exercer tes droits (accès, rectification, effacement), écris à :{" "}
          {c.editor.email ?? <span className="text-warn">{MISSING}</span>}. Tu peux aussi saisir la CNIL (cnil.fr).
        </p>
      </section>
    </LegalPage>
  );
}
