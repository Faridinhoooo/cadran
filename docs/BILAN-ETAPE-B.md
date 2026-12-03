# Bilan de l'étape B : fiabilisation du catalogue

Date : 2026-12-03. Mesures prises sur la base locale avec `scripts/stage-b-metrics.ts`. Avant : `docs/metrics-avant-etape-b.json`. Après : `docs/metrics-apres-etape-b.json`.

Rien n'a été déployé. Aucune donnée n'a été supprimée. Toutes les nouvelles données sont dans des fichiers versionnés de `data/sources/` ; il suffit de retirer une entrée pour annuler la modification correspondante.

## Tableau avant / après

| Indicateur | Visibles avant | Visibles après | 200–400 € avant | 200–400 € après |
|---|---|---|---|---|
| Fiches | 281 | 281 | 12 | 12 |
| PENDING (en attente) | 233 | 224 | 11 | 12 |
| REVIEW (donnée incorrecte) | 22 | 15 | 1 | 0 |
| REJECTED (non conforme) | 26 | 42 | 0 | 0 |
| Prêtes pour la validation manuelle | 0 | 1 | 0 | 1 |
| Caractéristiques vérifiées | 132 | 136 | 11 | 12 |
| Photo authentique vérifiée | 58 | 58 ¹ | 2 | 3 |
| Date de commercialisation officielle | 37 | 38 | 0 | 1 |
| Mises à jour système documentées | 80 | 80 | 2 | 2 |
| Sécurité documentée (source officielle) | 70 | 140 | 2 | 10 |
| Sécurité ≥ 24 mois documentée | 48 | 102 | 2 | 10 |
| Prix vérifié (offre < 72 h) | 40 | 40 | 8 | 8 |
| dont coût total livré connu | 10 ² | 40 | — | 8 |

¹ Le REDMI Note 15 5G gagne une photo. La photo Icecat du Galaxy A23 5G, qui est un visuel graphique, est maintenant marquée « incorrecte ». Le total ne bouge donc pas.
² Chiffre mesuré en production lors de la vérification précédente.

**Pourquoi 16 rejets de plus.** Les échéances officielles du Xiaomi Security Center montrent que 16 modèles Xiaomi, REDMI ou POCO visibles ont moins de 24 mois de correctifs. La règle n'a pas changé : ce sont des fiches qui étaient « en attente » faute de source, et qui sont maintenant tranchées.

## Ce qui a été fait

1. **Échéances de sécurité Xiaomi.**
   - 97 échéances relevées sur le [Xiaomi Security Center](https://trust.mi.com/misrc/updates/phone) (`data/sources/xiaomi-security-eol.json`), dont 88 rattachées à une fiche.
   - Le rattachement se fait par nom exact. Seule tolérance : un « 5G » absent du nom, et jamais dans l'autre sens (le Redmi 13C 4G n'est pas le 13C 5G).
   - Six modèles restent non rattachés volontairement.
   - Les mises à jour système restent « non documentées » : Xiaomi ne publie aucun engagement de versions majeures. « 48 mois d'expérience comme neuve » n'en est pas un.
2. **Borne légale EPREL.**
   - Le règlement (UE) 2023/1670 s'applique depuis le 20 juin 2025. Un modèle déclaré dans EPREL avec N ans de mises à jour reçoit donc des correctifs au moins jusqu'au 20 juin 2025 + N ans (2030-06-20 pour 5 ans).
   - Cette borne est affichée « Au moins jusqu'au … ». Elle ne remplace jamais une échéance officielle datée.
3. **Prix hors livraison et total livré.** Les conditions officielles sont versionnées dans `data/sources/shipping-policies.json` et appliquées seulement si la boutique est elle-même le vendeur :
   - Samsung : « Livraison offerte pour les produits Mobiles », « sans montant minimum d'achat », hors vendeurs tiers ([page officielle](https://www.samsung.com/fr/shop/avantages/mobile/)). La clause des CGV « hors participation aux frais de port » dit seulement que la livraison n'est pas comprise dans le prix.
   - Xiaomi : livraison gratuite dès 69 € ([FAQ](https://www.mi.com/fr/support/faq/details/KA-07864/)). C'est le seuil le plus strict : l'autre page officielle indique 20 €.
   - 88 offres locales passent de « hors frais · livraison à vérifier » à « frais inclus · livraison gratuite ».
   - Le code d'affichage (`src/lib/price.ts`) distinguait déjà les deux cas. La page Couverture est mise à jour.
4. **RAM facultative pour les iPhone.** Apple ne publie pas la mémoire vive. Elle n'est plus exigée pour cette marque, mais reste vérifiée si elle est renseignée.
5. **Contradiction de RAM du POCO X8.** La fiche officielle liste 8 Go + 256 Go et 12 Go + 256 Go. Le contrôle tient maintenant compte de la RAM relevée sur chaque offre.
6. **Anomalies de production.**
   - A2 : la photo Icecat du Galaxy A23 5G est marquée « incorrecte ».
   - A4 : le questionnaire précise qu'exclure Xiaomi n'exclut pas REDMI ni POCO.
   - A5 : codes de base du Galaxy S26 et du A17 5G ajoutés pour Icecat. La fiche Icecat SM-S942BZKHEUB existe avec une image.
   - A6 : la mention « visuel du modèle » s'affiche aussi dans le bloc « frais à vérifier » des reconditionnés.
   - A1 : liste versionnée des photos libres validées (`data/sources/photos-libres.json`, 6 photos avec auteur et licence), importée à chaque build sans interroger Wikimedia.
7. **Dates officielles.** Galaxy A17 5G : « d'ores et déjà commercialisé en France » selon le [communiqué Samsung France du 22-08-2025](https://news.samsung.com/fr/galaxy_a17_5g) (`data/sources/release-dates.json`). Galaxy A27 5G : le [communiqué](https://news.samsung.com/fr/galaxy-a27-5g) dit « très prochainement », sans date. Rien n'est retenu.
8. **Photos de la tranche 200–400 €.**
   - Retenue : *REDMI Note 15 5G back* (Maksdroider, CC BY-SA 4.0), conforme au visuel de la page officielle française.
   - Écartées : les photos du Note 17, du Note 15 Pro et du Note 15 Pro+. Ce sont des exemplaires du marché chinois, dont les caractéristiques diffèrent (batterie de 7 000 mAh contre 6 580 mAh pour le Note 15 Pro 5G français).

## Reste à faire (non traité ou bloqué)

- **Dates de commercialisation Xiaomi, REDMI et POCO.** Aucune page officielle consultable ne donne de date de mise en vente française. C'est le point bloquant principal de la tranche 200–400 €.
- **Mises à jour système Xiaomi.** Aucun engagement publié : le point reste « manquant » tant que Xiaomi ne publie rien.
- **Rattachement EPREL des Xiaomi.** Il faut une correspondance code ↔ nom. Les étiquettes énergie PDF de Xiaomi nécessitent un téléchargement, qui demande ton accord.
- **A3 (Galaxy S25 Edge).** Le lien redirige vers la page partagée S25 Ultra | Edge. Non traité.
- **Galaxy A17 5G.** Toutes les conditions sont remplies ; il ne manque que ta validation manuelle dans `/admin`.
- **Photos à rechercher.** POCO X8 et X8 Pro, Redmi 17 5G, 17C 5G et 13C 5G : aucune photo libre fiable trouvée.

## Vérifications

- `vitest` : 232 tests réussis (224 avant ; ajouts : livraison, borne EPREL, RAM des iPhone, RAM par variante).
- `tsc --noEmit` : aucune erreur.
- `eslint` : 0 erreur, 2 avertissements déjà présents.
- À la prochaine reconstruction Vercel, l'étape `official` applique les échéances Xiaomi et les dates de communiqués. `saveOffers` applique la livraison. Les photos libres sont importées sans l'étape `media`. Ces chemins de build n'ont pas encore été exécutés en conditions réelles ; ils le seront au prochain déploiement, qui attend ton accord.
