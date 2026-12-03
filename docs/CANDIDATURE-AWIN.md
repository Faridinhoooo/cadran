# PickJust — préparation de la candidature Awin

État au 3 décembre 2026.

Les chiffres viennent d'une reconstruction complète identique au build Vercel : copie propre du dépôt, base vide, `vercel-build` limité à l'import. Cette reconstruction inclut les corrections de ce document, qui ne sont pas encore poussées.

Le document distingue :
- **Fait vérifié** : mesuré sur cette base ou constaté en production le 3 décembre 2026.
- **Estimation** : dépend de flux Awin que nous n'avons pas encore. Toute estimation est marquée comme telle.

L'étape C (filtrage public) reste désactivée. Aucune donnée n'a été supprimée et aucune dépense engagée.

---

## 0. Vérifications préalables

### Déploiement de 08ed375 (fait vérifié)

- Statut GitHub/Vercel du commit : « Deployment has completed ».
- Catalogue public non réduit : le sitemap de production liste **281 fiches téléphone**, contre 279 avant ce déploiement.
- `/admin` répond 404 en production.
- Nouvelles données visibles en production :
  - Échéance PSTI sur l'OPPO Find X9 (« jusqu'au 2031-10-28 »).
  - Puce Exynos 1480 sur le Galaxy A37, marquée « Source officielle ».

### Références européennes : Samsung Indonésie (fait vérifié)

Les communiqués indonésiens utilisent les mêmes codes de base que les modèles européens (suffixe EUB) : SM-A266B pour l'A26, SM-A366B pour l'A36. Les fiches officielles Samsung Irlande des codes européens confirment les puces :

| Modèle | Code européen | Fiche Samsung Irlande |
|---|---|---|
| Galaxy A26 5G | SM-A266BZKCEUB | « AP: Exynos 1380 (Global), Exynos 1280 (LA) » |
| Galaxy A36 5G | SM-A366BLVGEUB | « AP: SM6475 » (référence Qualcomm) |

- **A26 :** la puce cite désormais la fiche européenne Samsung Irlande comme source principale.
- **A36 :** la fiche irlandaise ne donne que la référence SM6475. Le nom commercial « Snapdragon 6 Gen 3 » vient du communiqué indonésien, sur le même code de base SM-A366B. La note de source le précise.

### Références européennes : déclarations PSTI britanniques (fait vérifié)

Les codes CPH des déclarations de conformité britanniques (`oppo.com/uk/pstisoc`, `oneplus.com/uk/pstisoc`) ont été comparés aux sources européennes. Les sources retenues sont :
- les pages Caractéristiques OPPO France et Belgique ;
- EPREL ;
- les données ouvertes de l'ANFR.

**Correspondances (34 entrées appliquées) :**
- 31 OPPO et 3 OnePlus ont un code identique dans une source européenne : OnePlus 15 et 15R via EPREL, Nord 4 via l'ANFR.
- Aucun code ne diffère.
- Chaque entrée appliquée porte maintenant son code britannique (`uk_code`) et la source européenne où ce code a été retrouvé (`eu_proof`).

**Entrées non retenues (13) :**
- **OPPO Reno12 F 5G :** le code britannique CPH2637 est, en France, celui du Reno12 FS 5G.
- **OPPO Reno11 F :** code introuvable dans une source européenne.
- **OnePlus Nord 5, Nord CE5, 13, 13R, Nord CE4 Lite, 12, Open, 12R, 11, Nord 3 et Nord CE3 Lite :**
  - les pages OnePlus France n'affichent pas le code ;
  - ces modèles sont absents d'EPREL (registre ouvert aux smartphones depuis juin 2025) et des données ANFR.

**Traitement :**
- Les 13 entrées restent dans le fichier, dans `non_retenus`, avec leur motif. Elles ne sont plus appliquées.
- Une source britannique n'est pas une preuve d'engagement pour le modèle vendu en France.
- **Conséquence visible au prochain déploiement :** ces 13 fiches perdent leur échéance « officielle ». En production aujourd'hui, la fiche OnePlus 13 affiche encore la date PSTI.

---

## 1. Les 29 fiches prêtes à valider

Une fiche est « prête » quand il ne reste que la validation manuelle. Le détail par fiche est dans [VALIDATION-MANUELLE.md](VALIDATION-MANUELLE.md) : RAM et stockage, photo et droits, sécurité, sources, réserves.

| Fiche | Prix vérifié le plus bas | Tranche | Identifiants pour un flux |
|---|---|---|---|
| Samsung Galaxy A37 5G | 549 € | 400–600 € | 1 EAN, 1 réf. |
| Samsung Galaxy S26 FE | 799 € | 600–800 € | 2 EAN, 1 réf. |
| Samsung Galaxy S25 | 902,05 € | 800–1 000 € | 2 EAN, 2 réf. |
| Samsung Galaxy Z Flip7 | 989 € (reconditionné) | 800–1 000 € | 1 EAN, 1 réf. |
| Samsung Galaxy S25 Ultra | 1 109 € (reconditionné) | plus de 1 000 € | 3 EAN, 1 réf. |
| Samsung Galaxy S26 | 1 119 € (reconditionné) | plus de 1 000 € | 1 EAN, 1 réf. |
| Samsung Galaxy Z Flip8 | 1 299 € | plus de 1 000 € | 3 EAN, 2 réf. |
| Samsung Galaxy S26+ | 1 369 € | plus de 1 000 € | 3 EAN, 2 réf. |
| Samsung Galaxy S25 Edge | 1 452,05 € | plus de 1 000 € | 1 EAN, 1 réf. |
| Samsung Galaxy S26 Ultra | 1 569 € | plus de 1 000 € | 1 EAN, 1 réf. |
| Samsung Galaxy Z Fold7 | 1 569 € (reconditionné) | plus de 1 000 € | 1 EAN, 1 réf. |
| Samsung Galaxy Z Fold8 | 1 999 € | plus de 1 000 € | 3 EAN, 2 réf. |
| Samsung Galaxy Z Fold8 Ultra | 2 199 € | plus de 1 000 € | 3 EAN, 2 réf. |
| Samsung Galaxy A15 5G | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy A17 5G | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy A25 5G | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy A26 5G | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy A36 5G | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy A56 5G | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy A57 5G | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy S24 | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy S24 FE | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy S24 Ultra | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy S24+ | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy S25 FE | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy S25+ | — | sans prix vérifié | 1 EAN, 1 réf. |
| Samsung Galaxy Z Flip6 | — | sans prix vérifié | 2 EAN, 1 réf. |
| Samsung Galaxy Z Fold6 | — | sans prix vérifié | 2 EAN, 1 réf. |
| REDMI Note 15 5G | — (dernier relevé 219 € chez Xiaomi, indisponible) | sans prix vérifié | aucun |

**Synthèse (fait vérifié) :**
- 29 fiches prêtes.
- 13 ont un prix vérifié. Pour 4 d'entre elles, ce prix est une offre reconditionnée Samsung : aucun prix neuf n'est vérifié.
- 16 sont sans prix vérifié.
- Marques : 28 Samsung et 1 REDMI.

## 2. Fiches qui ne manquent que d'un prix marchand (fait vérifié)

**16 fiches.** Ce sont les 16 fiches prêtes sans prix vérifié du tableau ci-dessus :
- **15 Samsung :** A15, A17, A25, A26, A36, A56, A57, S24, S24+, S24 Ultra, S24 FE, S25+, S25 FE, Z Flip6, Z Fold6.
- **1 REDMI :** Note 15 5G.

Leurs caractéristiques, leur photo, leurs dates et leur suivi logiciel sont validés. Seul un prix vérifié leur manque pour figurer dans les trois recommandations.

À noter : le Galaxy A27 5G a un prix vérifié (379 €) et ne manque que d'une date de lancement datée par une source officielle. Il n'entre dans aucune catégorie demandée.

## 3. Fiches qui ne manquent que d'une photo authentique et autorisée (fait vérifié)

**6 fiches.** Elles ont un prix vérifié ; il ne leur manque qu'une photo contrôlée du modèle exact.

| Fiche | Prix vérifié |
|---|---|
| REDMI 17 5G | 229 € |
| REDMI Note 17 5G | 279 € |
| POCO X8 | 299 € |
| POCO X8 Pro | 359 € |
| REDMI Note 17 Pro 5G | 379 € |
| REDMI Note 17 Pro Max 5G | 499 € |

## 4. Fiches qui ne manquent que d'un prix et d'une photo (fait vérifié)

**4 fiches :**

| Fiche | Dernier prix relevé, non retenu |
|---|---|
| REDMI Note 15 Pro 5G | 329 € chez Xiaomi, indisponible |
| REDMI Note 15 Pro+ 5G | 399 € chez Xiaomi, indisponible |
| Google Pixel 10a | 649 € chez Google, prix obsolète |
| Google Pixel 11 | aucune offre relevée |

## 5. Fiches potentiellement déblocables par des flux Awin

### Faits vérifiés

- **Le rattachement est exact uniquement.** Un produit de flux n'est rattaché à une fiche que si son EAN ou sa référence fabricant figure déjà dans le catalogue (`scripts/feeds.ts`). Les autres lignes sont mises de côté, jamais devinées. Les mises de côté sont listées dans `data/flux-a-verifier/<flux>.csv`.
- **Seules des fiches Samsung ont des identifiants.**
  - 44 des 233 fiches visibles non rejetées ont au moins un EAN ou une référence ; toutes sont Samsung.
  - Les fiches Apple, Google, Xiaomi, REDMI, POCO, OPPO, OnePlus, HONOR, Nothing, realme, vivo, Motorola et ASUS n'en ont aucun. Un flux Awin ne pourrait aujourd'hui rattacher aucune de leurs offres.
- **Chaque fiche Samsung prête n'a que 1 à 3 EAN connus,** c'est-à-dire une ou quelques combinaisons couleur et capacité. Une offre marchande sur une autre couleur porte un autre EAN : elle sera mise de côté.
- **Les images des flux** sont enregistrées en qualité « marchand », non vérifiées. Elles ne lèvent un manque de photo qu'après contrôle visuel dans l'administration.

### Estimations

Elles dépendent des annonceurs qui accepteront PickJust et de leurs références.

| Catégorie | Nombre | Déblocable par un flux Awin, en l'état du code |
|---|---|---|
| Prix seul (section 2) | 16 | **au plus 15** (les Samsung) ; REDMI Note 15 5G non rattachable faute d'identifiant |
| Photo seule (section 3) | 6 | **0 automatiquement** ; possible après contrôle manuel d'une image marchande |
| Prix et photo (section 4) | 4 | **0** : aucun identifiant |
| **Total** | **26** | **au plus 15 fiches** deviendraient éligibles aux trois recommandations |

- Le chiffre de 15 est un **plafond**, pas une prévision. Il suppose qu'un annonceur vende chacun de ces modèles neuf, dans la couleur et la capacité dont nous avons l'EAN.
- Avec un seul EAN par fiche, il est probable qu'une partie seulement soit couverte. Nous ne pouvons pas le chiffrer avant d'avoir les flux.

## 6. Répartition par marque et par tranche de budget

### Fiches potentiellement concernées (sections 2 et 4, 20 fiches, fait vérifié)

- **Par marque :** Samsung 15, REDMI 3, Google 2.
- **Par tranche :** 16 n'ont aucun prix relevé, donc aucune tranche n'est déterminable. Les 4 autres, d'après leur dernier prix non vérifié : 200–300 € (1), 300–400 € (2), 600–800 € (1).

### Tranche 200–400 € (fait vérifié)

- **12 fiches** visibles et non rejetées s'y situent (prix vérifié ou dernier relevé), **toutes Xiaomi** sauf une :
  - 11 REDMI ou POCO ;
  - 1 Samsung (A27).
- **9** ont un prix vérifié.
- **1 seule** est prête : REDMI Note 15 5G. Son prix n'est **pas** vérifié, car le produit est indisponible chez Xiaomi.
- **Aucune** n'a d'EAN ou de référence fabricant, à l'exception du Galaxy A27.

**Estimation :** des flux Awin ne débloqueraient **aucune** fiche de cette tranche en l'état du code. Le levier dans cette tranche est la photo (5 des 6 fiches de la section 3, de 229 à 379 €) et l'ajout d'identifiants Xiaomi, pas les flux marchands.

### Prix vérifiés de l'ensemble du catalogue visible (fait vérifié)

40 fiches ont un prix vérifié :

| Tranche | Nombre |
|---|---|
| moins de 200 € | 1 |
| 200–300 € | 6 |
| 300–400 € | 3 |
| 400–600 € | 3 |
| 600–800 € | 2 |
| 800–1 000 € | 6 |
| plus de 1 000 € | 19 |

## 7. État technique de l'intégration Awin

### Prêt (fait vérifié)

- **Lecture des flux** (`scripts/feeds.ts`, 8 tests) :
  - colonnes Awin `aw_deep_link`, `ean`, `mpn` / `model_number`, prix, livraison, stock et état ;
  - flux gzip ;
  - plusieurs flux nommés via la variable privée `MERCHANT_FEEDS`.
- **Règles de fiabilité :**
  - L'état neuf ou reconditionné doit être indiqué, jamais supposé.
  - Une livraison vide est « inconnue ».
  - L'occasion est ignorée.
  - La capacité du libellé doit concorder avec l'identifiant.
  - Le réimport ne crée pas de doublon.
- **Exécution :** l'étape tourne au build Vercel (`--only=…,offers`) dès que `MERCHANT_FEEDS` est défini dans les variables Vercel. Sans variable, l'étape est ignorée.
- **Mentions :** l'interrupteur `AFFILIATION_ACTIVE=1` bascule les textes des mentions légales, de la confidentialité, du classement et des fiches.

### Corrigé aujourd'hui (non poussé)

- **`rel="sponsored"` sur tous les liens d'offre.** Le helper `offerRel()` l'applique quand l'affiliation est active : résultats, pages budget, fiche (y compris l'offre à livraison inconnue et l'offre en rupture), suivis de prix. Avant, seul le bouton principal de la fiche était concerné. Les liens de recherche neutres gardent `nofollow`.
- **Mentions légales cohérentes.** Avec `AFFILIATION_ACTIVE=1` et sans identité d'éditeur, la page n'affiche plus « sans publicité ni activité commerciale » à côté de « peut percevoir une commission ». Les champs d'identité s'affichent « À compléter ».
- **Accord grammatical** sur les pages budget : « 1 modèle · 1 offre ».

### Manquant (fait vérifié)

1. **Identifiants hors Samsung :** aucun EAN ni référence pour 189 fiches visibles non rejetées. C'est la limite principale de couverture.
2. **Une seule combinaison par fiche Samsung :** le rattachement par code de base (par exemple SM-A266B, plus la capacité lue dans le libellé) n'existe pas. Il demanderait une règle de capacité aussi stricte que l'actuelle.
3. **Fichier des lignes mises de côté non consultable sur Vercel :** le CSV écrit pendant le build ne survit pas au déploiement. Il est consultable seulement en lançant l'import en local.
4. **Le relevé quotidien GitHub** (`actualisation.yml`) ne reçoit pas `MERCHANT_FEEDS` : l'historique des prix n'intégrera pas les offres Awin tant que le secret n'y est pas ajouté.

### Mise à jour du 3 décembre 2026 (local, non poussé)

- **Flux enrichi Awin (format Google, JSON Lines)** lu en plus du CSV : `gtin`, `mpn`, `brand`, `color`, `condition`, `availability`, `price` avec devise, `shipping` (France), `product_detail` (capacité, RAM), `certification` (numéro EPREL). Téléchargement par l'API Awin avec `AWIN_API_TOKEN`, 5 requêtes par minute au plus.
- **Propositions de rapprochement** pour les identifiants inconnus : fichier local `data/flux-propositions/propositions.json` (hors Git, hors Vercel), écran `/admin/rapprochements` (local uniquement). Une validation manuelle écrit `data/sources/correspondances-flux.json` ; rien n'est publié sans elle.
- **État absent :** « neuf » seulement pour un flux au format Google, avec une règle vérifiée de l'annonceur dans `data/sources/annonceurs-flux.json` (vide aujourd'hui) et sans mot contraire dans la ligne. Sinon, la ligne reste en attente.
- **Pages À propos et Contact** créées ; liens ajoutés au pied de page et au plan du site. Le contact reprend `EDITEUR_EMAIL` (déjà utilisée par les mentions légales).
- **Toujours manquant :** identité de l'éditeur et statut (votre décision), format du lien de suivi Awin à confirmer dans votre espace éditeur (le champ `link` du flux Google est documenté comme « non trackable »), secret `MERCHANT_FEEDS` dans le relevé GitHub.

## 8. Défauts visibles susceptibles de gêner la candidature

### Faits vérifiés en production ou sur la base reconstruite

1. **Identité de l'éditeur.** Les mentions légales présentent PickJust comme édité « à titre non professionnel », de façon anonyme (LCEN art. 6, III, 2), « sans activité commerciale ».
   - Percevoir des commissions d'affiliation est une activité commerciale : ce régime ne s'appliquera plus.
   - Awin demande aussi l'identité de l'éditeur à l'inscription.
   - **C'est une décision qui vous appartient :** statut, identité publiée, variables `EDITEUR_*`.
2. **Peu de prix affichés.** 233 des 281 fiches visibles n'ont aucune offre relevée ; 40 ont un prix vérifié.
   - Pages budget : 1 modèle à 150 € et 1 modèle à 200 €.
   - Un examinateur verra un comparateur avec peu de prix sur les petits budgets.
3. **Photos.** 219 des 281 fiches visibles n'ont aucune photo et affichent une illustration générique ; 58 n'ont qu'un rendu fabricant Icecat.
   - Le Galaxy S25 n'a que le rendu Icecat.
   - Celui du S26 porte du texte marketing ; une photo Commons réelle existe aussi.
4. **Prix reconditionnés seuls** pour Z Flip7, S25 Ultra, S26 et Z Fold7. Ils sont signalés comme reconditionnés, mais aucun prix neuf n'est vérifié.
5. **Fiches visibles non validées.** 48 fiches au statut « rejetée » et 225 « en attente » restent publiques, puisque l'étape C est désactivée, comme demandé. Leurs mentions « non vérifié » sont honnêtes mais nombreuses.
6. **Pas de page « Contact » ni « À propos ».** `/contact` et `/a-propos` renvoient 404 ; l'adresse de contact n'apparaît que dans les mentions légales.
7. **Échéances OnePlus retirées.** Au prochain déploiement, 11 fiches OnePlus et 2 OPPO n'afficheront plus d'échéance de sécurité officielle (section 0). C'est voulu, mais visible.

### Constaté sans défaut

- Accueil, catalogue, pages budget et fiches répondent 200 et s'affichent correctement.
- Aucun texte de remplissage visible.

---

## Fichiers modifiés depuis 08ed375 (non poussés)

| Fichier | Modification |
|---|---|
| `data/sources/official-releves.json` | A26 : source Samsung Irlande (code EUB) ; A36 : note SM6475 |
| `data/sources/psti-security-eol.json` | `uk_code` et `eu_proof` sur 34 entrées ; 13 entrées déplacées dans `non_retenus` |
| `scripts/official.ts` | type `PstiEntry` ; note listant les entrées non retenues |
| `src/lib/site-config.ts` | `offerRel()` ; régime anonyme désactivé quand l'affiliation est active |
| Pages résultats, budget, fiche et suivis | `rel={offerRel()}` |
| Pages budget | accord singulier et pluriel |
| `tests/psti.test.ts`, `tests/offer-rel.test.ts` | 3 tests ajoutés (245 au total, tous passent) |
| `docs/CANDIDATURE-AWIN.md` | ce document |
