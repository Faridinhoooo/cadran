# Bilan final de l'étape B (corrections avant déploiement)

Date : 2026-12-03. Mesures prises sur la base locale avec `scripts/stage-b-metrics.ts`.
- Avant l'étape B : `docs/metrics-avant-etape-b.json`.
- Premier bilan : `docs/metrics-apres-etape-b.json`.
- État final : `docs/metrics-final-etape-b.json`.

Rien n'a été poussé ni déployé. Aucune donnée n'a été supprimée. Les règles « dans ton budget » sont inchangées. Les nouvelles données sont dans des fichiers versionnés de `data/sources/` : retirer une entrée annule la modification à la reconstruction suivante.

## Chiffres

| Indicateur | Visibles : avant | 1er bilan | final | 200–400 € : avant | 1er bilan | final |
|---|---|---|---|---|---|---|
| Fiches | 281 | 281 | 281 | 12 | 12 | 12 |
| Prêtes pour la validation manuelle | 0 | 1 | **23** | 0 | 1 | **2** |
| PENDING | 233 | 224 | 224 | 11 | 12 | 12 |
| REVIEW (donnée incorrecte) | 22 | 15 | 15 | 1 | 0 | 0 |
| REJECTED (non conforme) | 26 | 42 | 42 | 0 | 0 | 0 |
| Date de lancement vérifiée | 37 | 38 | **74** | 0 | 1 | **9** |
| Mises à jour système documentées | 80 | 80 | **94** | 2 | 2 | **11** |
| Sécurité documentée | 70 | 140 | 141 | 2 | 10 | 11 |
| Sécurité ≥ 24 mois documentée | 48 | 102 | 103 | 2 | 10 | 11 |
| Caractéristiques vérifiées | 132 | 136 | 136 | 11 | 12 | 12 |
| Photo authentique vérifiée | 58 | 58 | 58 | 2 | 3 | 3 |
| Prix vérifié (offre < 72 h) | 40 | 40 | 40 | 8 | 8 | 8 |

Aucune fiche n'est publiée automatiquement : « prête » veut dire que toutes les conditions sont remplies et qu'il ne manque que ta validation dans `/admin`.

## 1. Dates de commercialisation

- La date exacte de mise en vente en France n'est plus bloquante. Sont acceptées :
  - une date ou une période officielle (communiqué ou page du fabricant, avec citation et adresse) ;
  - une période française ou européenne confirmée par au moins deux sources fiables indépendantes et concordantes (niveau « Sources concordantes »).
- Les autres conditions restent exigées : vente en France depuis 2023, référence européenne identifiée, disponibilité française confirmée, au moins 24 mois de sécurité.
- Précision respectée : mois seul quand seul le mois est connu (`2026-01`), jamais de jour inventé.
- Sources exclues par contrôle automatique : Les Numériques, 01net, Frandroid, Numerama.
- 37 entrées dans `data/sources/release-dates.json` :
  - Xiaomi France (pages officielles de lancement) : REDMI Note 15 5G, 15 Pro 5G, 15 Pro+ 5G (janvier 2026), Note 17 5G, 17 Pro 5G, 17 Pro Max 5G (septembre 2026), POCO X8 Pro (mars 2026).
  - Sources concordantes (Europe) : POCO X8 (septembre 2026), Redmi 17 5G (août 2026).
  - Samsung Newsroom France : séries S24, S25, S26, S24 FE, S25 FE, S26 FE, S25 Edge, Z Fold6/Flip6, Z Fold7/Flip7, Z Fold8/Fold8 Ultra/Flip8, A15 5G, A17 5G, A25 5G, A26/A36/A56, A37/A57. Quand la phrase ne nomme pas la France, la portée enregistrée est « monde ».
  - Laissés sans date : Galaxy A27 5G (« très prochainement », toujours en attente), Redmi 17C 5G (sources discordantes), Redmi 13C 5G (aucune source européenne fiable).

## 2. EPREL (étiquettes et fiches PDF officielles)

- 40 PDF Xiaomi téléchargés depuis les pages d'achat publiques de mi.com/fr. Le code réglementaire est lu sur l'étiquette, avec un contrôle de la marque.
- 19 correspondances Xiaomi, REDMI et POCO (`data/sources/xiaomi-eprel-codes.json`) et 9 Google Pixel tirées des guides réglementaires officiels (`data/sources/google-eprel-codes.json`).
- Résultat local : 14 modèles Xiaomi et 10 Google rattachés à une fiche EPREL.
- Écartés par les contrôles :
  - Redmi 13C 5G : la page affiche l'étiquette du Xiaomi 18 Pro Max.
  - POCO F9 Pro et F9 Ultra : la batterie EPREL ne correspond pas au catalogue (7 880 contre 6 330 mAh, et 6 160 contre 8 050 mAh). Les valeurs du catalogue semblent inversées : à vérifier avant tout rattachement.
  - Redmi 15 5G, 15C 5G et Note 14 Pro 5G : codes absents de l'API publique EPREL.
- Engagement minimal contre date établie : EPREL donne un nombre d'années. La fiche affiche « Au moins jusqu'au … » (20 juin 2025 + N ans). Une échéance officielle datée l'emporte toujours.

## 3. Photographies

- Exclusions maintenues : photo Icecat du Galaxy A23 5G, photos de variantes chinoises (Note 15 Pro, 15 Pro+, Note 17).
- Aucune nouvelle photo libre compatible trouvée pour la tranche 200–400 €.
- Modèles qu'une intégration Awin pourrait débloquer (visibles, avec prix, sans photo vérifiée) :
  - 200–400 € : Redmi 17C 5G, Redmi 13C 5G, Redmi 17 5G, POCO X8, REDMI Note 17 5G, POCO X8 Pro, REDMI Note 17 Pro 5G. Les Redmi 15 5G et 15C 5G sont juste en dessous, à 189 € et 199 €.
  - Autres : Note 17 Pro Max, Xiaomi 17T et 17T Pro, POCO F9 Pro/Ultra, Xiaomi 18 Pro/Pro Max, iPhone 16 à 18, Galaxy S25 et S26 (photo marquée incorrecte).
  - Condition : aucun de ces modèles Xiaomi ou Apple n'a d'EAN ni de référence fabricant dans le catalogue. Le rapprochement Awin devra se faire par identifiant, jamais par nom.

## 4. Corrections restantes

- **Galaxy S25 Edge** : traité. Le lien mène à la page d'achat « Galaxy S25 Edge » de Samsung (SM-S937B, 512 Go, 1 452,05 €). Date officielle ajoutée (30-05-2025). La fiche est prête pour la validation manuelle.
- **Galaxy A27 5G** : toujours en attente, faute de commercialisation confirmée.
- **Prêtes pour la validation manuelle (23)** : Galaxy S24, S24+, S24 Ultra, S24 FE, S25+, S25 Ultra, S25 Edge, S25 FE, S26+, S26 Ultra, S26 FE, A15 5G, A17 5G, A25 5G, A56 5G, Z Flip6, Z Fold6, Z Flip7, Z Fold7, Z Flip8, Z Fold8, Z Fold8 Ultra, REDMI Note 15 5G.
- **Il ne manque qu'une photo** : Redmi 17 5G (229 €), POCO X8 (299 €), REDMI Note 17 5G (299 €), POCO X8 Pro (359 €), REDMI Note 17 Pro 5G (399 €), Note 17 Pro Max, Note 15 Pro 5G et Pro+.
- **Autres blocages** :
  - Galaxy A26, A36, A37 et A57 : la puce n'est pas vérifiée.
  - Galaxy S25 et S26 : photo incorrecte.

## 5. Tests et build

- `vitest` : 239 tests réussis (232 au premier bilan). Ajouts : règles de date, entrées de dates versionnées, cohérence des codes EPREL.
- `tsc --noEmit` : aucune erreur. `eslint` : 0 erreur, 2 avertissements déjà présents.
- **Build simulé façon Vercel : réussi (code 0).**
  - Copie propre des fichiers suivis, sans `data/catalog.db`, `node_modules` ni `.next`, comme sur Vercel.
  - Commandes : `npm ci`, puis `npm run vercel-build` (`VERCEL=1`), c'est-à-dire import complet avec `--deploy` puis `next build`.
  - La base locale n'a pas été touchée.
- Nouveaux imports exécutés dans ce build :
  - échéances Xiaomi Security Center : 88 fiches ;
  - dates des communiqués : 29 fiches, plus 10 avec les entrées Samsung ajoutées ensuite ;
  - EPREL, avec les nouvelles correspondances : 408 mises à jour ;
  - photos libres : 6 ;
  - frais de livraison officiels appliqués aux offres.
- Contrôle qualité : 97 offres récentes et 424 modèles, au-dessus des minimums de 50 et 200.
- Chiffres de la base reconstruite à neuf, avec les offres relevées pendant le build : 279 fiches visibles, **24 prêtes pour la validation manuelle**, 72 dates vérifiées. Dans la tranche 200–400 € : 10 fiches, dont 1 prête.
- Écart avec la base locale : il vient des offres du jour (prix, disponibilité). Aucune règle ne diffère.

## Limites

- Redmi 13C 5G et 17C 5G : pas de date fiable, pas de photo, pas de code EPREL sûr.
- Mises à jour système Xiaomi : seul EPREL donne un engagement chiffré. Aucune autre source n'en publie.
- OPPO, OnePlus, HONOR et Nothing : sans offre suivie ni code EPREL rattaché, ces fiches restent en attente.
