import type { Metadata } from "next";
import Link from "next/link";
import { Field, LegalPage } from "@/components/LegalPage";
import { MISSING, siteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact", description: "Contacter l'éditeur de PickJust et signaler une erreur." };

export default function Page() {
  const c = siteConfig();
  const email = c.editor.email;
  return (
    <LegalPage title="Contact" updated="3 décembre 2026">
      <section>
        <h2>Écrire à l&apos;éditeur</h2>
        <dl className="mt-3">
          <Field label="Adresse électronique" value={email} missing={MISSING} />
        </dl>
        {email && (
          <p className="mt-3">
            <a href={`mailto:${email}`}>Écrire à {email}</a>
          </p>
        )}
        <p className="mt-3 text-sm text-muted">
          Le site ne propose pas de formulaire : aucune donnée personnelle n&apos;est collectée par PickJust. Ton message n&apos;est
          utilisé que pour te répondre.
        </p>
      </section>
      <section>
        <h2>Signaler une erreur</h2>
        <p>
          Un prix, une caractéristique, une photo ou une date inexacte ? Indique la fiche concernée (son adresse suffit) et, si possible,
          la source qui permet de corriger : nous vérifions avant de modifier.
        </p>
      </section>
      <section>
        <h2>Éditeur et hébergeur</h2>
        <p>
          Voir les <Link href="/mentions-legales">mentions légales</Link>. La méthode et l&apos;indépendance du site sont présentées sur la page{" "}
          <Link href="/a-propos">À propos</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
