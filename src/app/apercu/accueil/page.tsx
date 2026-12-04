import { redirect } from "next/navigation";

// L'aperçu est devenu l'accueil : l'ancienne adresse locale renvoie vers la page principale.
export default function HomePreview() {
  redirect("/");
}
