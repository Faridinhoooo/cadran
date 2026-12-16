import type { Metadata } from "next";
import { Field, LegalPage } from "@/components/LegalPage";
import { MISSING, siteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mentions légales", description: "Éditeur, hébergeur et contact du site PickJust." };

export default function Page() {
  const c = siteConfig();
  return (
    <LegalPage title="Mentions légales" updated="16 décembre 2026">
      <section>
        <h2>Éditeur du site</h2>
        <p>Site publié à l&apos;adresse <a href={c.url}>{c.url.replace(/^https?:\/\//, "")}</a>.</p>
        {c.nonProfessional ? (
          <>
            <p>
              PickJust est un site gratuit édité par un particulier. Les coordonnées de contact figurent ci-dessous.
            </p>
            <dl className="mt-3">
              <Field label="Contact" value={c.editor.email} missing={MISSING} />
            </dl>
          </>
        ) : (
        <dl className="mt-3">
          <Field label="Nom ou raison sociale" value={c.editor.name} missing={MISSING} />
          <Field label="Statut" value={c.editor.status} missing={MISSING} />
          <Field label="Adresse" value={c.editor.address} missing={MISSING} />
          <Field label="SIREN" value={c.editor.siren} missing={MISSING} />
          <Field label="Contact" value={c.editor.email} missing={MISSING} />
          <Field label="Directeur de la publication" value={c.editor.publicationDirector} missing={MISSING} />
        </dl>
        )}
      </section>
      <section>
        <h2>Hébergeur</h2>
        <dl className="mt-3">
          <Field label="Nom" value={c.host.name} missing={MISSING} />
          <Field label="Adresse" value={c.host.address} missing={MISSING} />
          {c.host.phone || !c.host.contact
            ? <Field label="Téléphone" value={c.host.phone} missing={MISSING} />
            : <Field label="Contact" value={c.host.contact} missing={MISSING} />}
        </dl>
      </section>
      <section>
        <h2>Propriété intellectuelle et sources</h2>
        <p>
          Les textes, l&apos;interface et les illustrations génériques du site appartiennent à l&apos;éditeur. Les caractéristiques et prix
          proviennent des sources citées sur chaque fiche et sur la page <a href="/couverture">Sources et couverture</a>. Les photos
          produit restent la propriété de leurs auteurs ; leur licence et leur auteur sont indiqués sous chaque image. Les marques
          citées appartiennent à leurs titulaires.
        </p>
      </section>
      <section>
        <h2>Rémunération et indépendance</h2>
        <p>
          {c.affiliate
            ? "Certains liens vers les vendeurs sont des liens d'affiliation, signalés comme tels : PickJust peut percevoir une commission si tu achètes après avoir cliqué, sans surcoût pour toi. Les commissions n'influencent ni le classement, ni les avis, ni les alternatives proposées."
            : "Les liens vers les vendeurs de smartphones ne rapportent actuellement aucune commission à PickJust."}{" "}
          Pour les eSIM de voyage, PickJust peut recevoir une commission si tu passes par un lien partenaire ou utilises le code PICKJUST chez Simbye. Cela ne change pas le classement.{" "}
          Le détail des critères est publié sur la page <a href="/classement">Comment nous classons</a>.
        </p>
      </section>
      <section>
        <h2>Signaler une erreur</h2>
        <p>Un prix, une caractéristique ou une date inexacte ? Écris-nous à l&apos;adresse de contact ci-dessus (voir aussi la page <a href="/contact">Contact</a>) en indiquant la fiche concernée.</p>
      </section>
    </LegalPage>
  );
}
