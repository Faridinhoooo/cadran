// Administration éditoriale : uniquement sur l'ordinateur de l'éditeur (next dev). En ligne (Vercel, next start),
// la page et son API répondent « introuvable » : aucune donnée d'administration n'est exposée publiquement.
export function adminEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.VERCEL !== "1" && process.env.ADMIN_DISABLED !== "1";
}
