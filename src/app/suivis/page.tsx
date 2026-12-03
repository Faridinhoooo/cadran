import type { Metadata } from "next";
import { SuivisList } from "./SuivisList";
import { offerRel } from "@/lib/site-config";

export const metadata: Metadata = { title: "Mes suivis de prix", robots: { index: false, follow: true } };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <h1 className="display text-4xl sm:text-6xl">Mes suivis de prix</h1>
      <p className="text-muted mt-3">Les téléphones dont tu surveilles le prix, comparés au meilleur prix vérifié du moment (neuf ou reconditionné).</p>
      <SuivisList rel={offerRel()} />
    </div>
  );
}
