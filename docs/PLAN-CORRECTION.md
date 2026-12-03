# PickJust — Fin de l'étape A et plan de correction (3 décembre 2026)

Les chiffres détaillés sont dans `docs/BILAN-ETAPE-A.md`. Pour régénérer ce fichier :

```
npx tsx scripts/validation-report.ts docs/BILAN-ETAPE-A.md
```

## Ce qui a été fait (étape A)

- **Statut calculé pour chaque fiche** : PUBLISHED, PENDING, REVIEW ou REJECTED (`src/lib/validation.ts`).
  - Chaque problème a une nature : *manquant*, *non vérifié*, *incorrect ou contradictoire*, ou *non conforme*.
  - Une donnée présente n'est vérifiée que si elle vient d'une page constructeur, d'EPREL ou d'Open Icecat (code exact).
  - Une saisie éditoriale ou une base communautaire (endoflife.date) reste « non vérifiée ».
- **Mises à jour majeures du système et correctifs de sécurité évalués séparément.**
- **Validation technique séparée de la disponibilité commerciale :**
  - le prix n'est jamais une condition de publication ;
  - la disponibilité commerciale est classée à part : prix vérifié, prix obsolète, indisponible, ou aucune offre.
- **Validation manuelle obligatoire avant PUBLISHED**, enregistrée dans `data/sources/validations.json`. Ce fichier est versionné et peut être annulé par Git.
- **Administration `/admin`**, accessible seulement avec `npm run dev` sur ton ordinateur. Elle permet :
  - de filtrer par marque, modèle, statut, motif et budget ;
  - de voir, pour chaque fiche, les corrections à faire et les sources enregistrées ;
  - de contrôler chaque photo (bon modèle ou photo incorrecte) ;
  - de valider la publication.
- **Protection** : en ligne, `/admin` et `/api/admin/*` répondent 404 avant tout rendu. Vérifié sur une version de production locale.
- **Rien n'a changé sur le site public**, et la base n'a pas été modifiée (lecture seule) :
  - 424 modèles, 7 856 caractéristiques, 303 photos, 131 offres, 278 politiques de support ;
  - les 281 fiches visibles sont toujours les mêmes ;
  - 217 tests passent, dont ceux du questionnaire et des recommandations.
- **Recommandations : règle conservée.**
  - Seuls les téléphones avec un prix vérifié dans le budget peuvent figurer parmi les 3 recommandations principales.
  - Le moteur n'en force jamais une troisième : une alternative n'est ajoutée que si elle apporte un avantage réel.

## Les 281 fiches visibles aujourd'hui

**Statuts calculés :**
- 0 PUBLISHED : aucune validation manuelle n'a encore été faite, c'est voulu ;
- 237 PENDING ;
- 18 REVIEW ;
- 26 REJECTED.

| Problème | Manquant | Non vérifié | Incorrect | Non conforme |
|---|---|---|---|---|
| Caractéristiques techniques | 94 | 69 | 9 (RAM contradictoire, puce non identifiée) | — |
| Photographies | 181 (illustration générique) | 41 (photos libres non contrôlées) | 3 (nom de fichier d'un autre modèle) | — |
| Source officielle (date, 5G, France) | 98 (date absente) | 146 (date communautaire ou éditoriale) | 6 (source exclue : Frandroid) | — |
| Mises à jour majeures du système | 190 | 7 | — | 4 (aucune politique publiée) |
| Correctifs de sécurité | 200 | 7 | — | 4 |
| Support restant inférieur à 24 mois | — | — | — | 22 |

**Prix (non bloquant) :**
- 41 prix vérifiés ;
- 5 prix obsolètes ;
- 5 modèles indisponibles ;
- 230 modèles sans offre relevée.

**Pourquoi presque aucune fiche ne passe :** trois causes représentent l'essentiel du blocage.
1. **Politique de mises à jour absente**, sur environ 200 fiches. Xiaomi, REDMI, POCO, OPPO, HONOR, realme, vivo et OnePlus ne publient pas d'échéance par modèle sur les pages consultées.
2. **Aucune photo du modèle exact**, sur 181 fiches.
3. **Date de sortie non officielle**, sur 244 fiches : 146 sont non vérifiées et 98 absentes.

**Rejetés (26) :**
- 22 modèles ont moins de 24 mois de correctifs restants (Pixel 6 et 7, Galaxy A13 à A55, S23, Z Fold4 et Z Flip4).
- 4 sont des iPhone 15 : Apple ne publie aucune durée, et ces modèles n'ont pas de déclaration EPREL.

**Points qui demandent ta décision :**
- **Règle EPREL (16 fiches visibles) :** 13 iPhone (16 et suivants), Galaxy A26, Galaxy A56 et realme 14 Pro. Le fabricant ne publie pas de date de fin, mais déclare dans EPREL au moins 5 ans de mises à jour, comptés après la fin de mise sur le marché. Ces fiches restent en attente tant que tu n'as pas décidé si cette déclaration vaut preuve des 24 mois. Je ne l'ai pas supposé.
- **RAM des iPhone :** Apple ne publie jamais la mémoire vive. Si la RAM reste une condition obligatoire, aucun iPhone ne pourra être publié. Il faut décider si la RAM est exigée pour iOS.
- **14 dates de sortie tirées de Frandroid** (6 parmi les fiches visibles). Il s'agit d'anciennes données, antérieures à l'exclusion de la source. Aucune preuve de publication n'en dépend. Elles sont gardées et signalées « à vérifier ».

## Plan de correction priorisé (étape B)

Les fiches sont classées par nombre de corrections restantes, puis par intérêt pour le marché français. Toutes ces corrections sont des ajouts de sources officielles, sans suppression.

| Ordre | Correction | Fiches débloquées | Budgets concernés |
|---|---|---|---|
| 1 | Dates officielles Samsung (communiqués Samsung Newsroom France) à la place d'endoflife.date | **24** passent à « prêt à valider » (Galaxy S24, S25, S26, Z Fold et Z Flip 6 à 8, A15, A17, A25, A27) | 200–300 €, 400–600 €, 600–800 €, plus de 800 € |
| 2 | Puce des Galaxy A16, A36, A37, A57 sur la fiche officielle, en plus de la date | 4 | 200–600 € |
| 3 | Photos autorisées pour Pixel 10a et Pixel 11 ; confirmation des appareils photo des Pixel 9a et 10 | 4 | 300–600 € |
| 4 | Tes décisions sur la règle EPREL et la RAM des iPhone, puis photos et dates Apple | jusqu'à 16 | 600 € et plus surtout |
| 5 | Remplacer les 14 dates Frandroid par une source officielle | 6 visibles + 8 en base | variés |
| 6 | Contrôle visuel des 41 fiches avec photos libres (dans `/admin`) | 41 photos contrôlées | tous |
| 7 | Correction des 9 contradictions de RAM et de puce | 9 | 300–600 € surtout |
| 8 | Xiaomi, REDMI, POCO, OPPO, HONOR, realme : dates de lancement officielles et engagements de mises à jour (pages support des marques, EPREL) | jusqu'à environ 130 | **moins de 200 € à 400 €**, où le catalogue est le plus faible |

**Budgets les plus fragiles :**
- **Moins de 200 €** : 2 modèles non rejetés avec un prix connu (REDMI 15 5G, 15C 5G), chacun avec 4 corrections.
- **200 à 300 €** : 7 modèles, dont 2 Samsung presque prêts.
- **300 à 400 €** : 6 modèles, dont aucun n'est proche d'une validation.
- Ce sont aussi les budgets les plus demandés. L'étape B devrait commencer par les corrections 1 et 2, puis s'attaquer à la correction 8 pour ces gammes.

## Awin, plus tard

- La fiabilité technique (statut) et la disponibilité commerciale (offres) sont désormais calculées séparément.
- Un flux Awin pourra s'ajouter aux offres via `scripts/feeds.ts`, déjà prêt. Les offres seront rattachées par code EAN ou MPN (table `product_ids`) et passeront les mêmes contrôles de fiabilité.
- Le statut éditorial et le classement n'en dépendront pas.

## Réversibilité

- Tout est en fichiers nouveaux. Aucune table et aucune donnée existante n'ont été modifiées.
- Pour annuler l'étape A, il suffit de supprimer ces fichiers ou de faire un `git revert` après le commit :
  - `src/lib/validation*.ts`, `src/lib/admin.ts`, `src/middleware.ts` ;
  - `src/app/admin`, `src/app/api/admin`, `src/components/AdminDashboard.tsx` ;
  - `scripts/validation-report.ts`, `data/sources/validations.json`, `tests/validation.test.ts`.
- Rien n'est commité ni déployé.
