# PickJust — Vérification de la production (3 décembre 2026)

- **Site vérifié :** https://pickjust.vercel.app, version du commit `096891c`. Vercel a confirmé le déploiement le 3 décembre 2026 à 04:20 UTC.
- **Prix en ligne :** dernier relevé le 3 décembre à 04:04 UTC (`/api/sante` : 97 offres actives, aucune source en échec).
- **Méthode :** tous les tests ci-dessous ont été exécutés sur le site en ligne entre 04:25 et 05:15 UTC, sauf mention contraire.

## Synthèse

| Domaine | Résultat |
|---|---|
| Sécurité | ✅ Conforme. Les adresses d'administration répondent 404. Aucune clé ni donnée d'administration exposée. |
| Questionnaire | ✅ Fonctionne sur 13 profils. Aucun téléphone au-dessus du budget. Aucun troisième choix forcé. Un point ergonomique sur l'exclusion des marques (voir A4). |
| Prix | ✅ Règle des 72 h en ligne et testée. Prix contrôlés conformes. 57 liens marchands sur 57 fonctionnent. Une page Samsung commune S25 Edge / S25 Ultra (voir A3). |
| Photos | ⚠️ 55 photos correctes sur 56. **Les photos Wikimedia ne sont pas en ligne** (voir A1). Une image Icecat n'est pas une photo du téléphone (voir A2). |
| Catalogue | 279 fiches visibles. 56 avec une photo authentique. 40 avec un prix vérifié. 46 avec au moins 24 mois de correctifs documentés par une source officielle. |

## 1. Sécurité

**Adresses d'administration** (commande `curl`, réponses HTTP) :

| Adresse | Méthode | Réponse |
|---|---|---|
| `/admin` | GET | 404 |
| `/admin/x` | GET | 404 |
| `/api/admin` | GET | 404 |
| `/api/admin/validation` | GET | 404 |
| `/api/admin/validation` | POST (JSON) | 404 |

**Fichiers sensibles :** tous répondent 404.
- `/.env`, `/.env.local`
- `/data/catalog.db`, `/data/sources/validations.json`, `/data/sources/catalog-policy.json`
- `/api`, `/api/offres`, `/api/models`

**API publiques :**
- `/api/modeles` (279 modèles) ne renvoie que l'identifiant, le nom, la marque, la gamme et la date de sortie.
- `/api/prix` (72 configurations) ne renvoie que le montant, son type (total ou hors frais), le vendeur et le lien.
- `/api/sante` ne renvoie que des dates et des compteurs.
- Aucun statut éditorial, aucune décision de validation, aucune clé.

**Code envoyé au navigateur :**
- Périmètre analysé : les 11 fichiers JavaScript et le HTML de l'accueil, d'une page de résultats et de la fiche POCO X8 Pro.
- Recherche effectuée : clés Awin, eBay, `MERCHANT_FEEDS`, Deploy Hook, jetons GitHub, clés privées, `validated_at`, `validations.json`, `AdminDashboard`.
- Résultat : aucune occurrence. Les seuls mots « password » viennent de l'analyseur d'adresses intégré au navigateur, pas d'une donnée.

## 2. Questionnaire et recommandations

**Parcours complet dans le navigateur :**
- Saisie : budget 300 €, neuf, priorité autonomie, « Les deux me vont ».
- Résultat : POCO X8 256 Go (299 €), REDMI Note 17 5G 256 Go (299 €) et REDMI 17 5G 128 Go (229 €).
- Une section « Et en iPhone ? » renvoie vers l'occasion, avec des prix non vérifiés et signalés comme tels.

**Profils testés par l'adresse de résultats :**

| Profil | Résultat | Hors budget ? |
|---|---|---|
| 100 €, neuf ou reconditionné, iPhone | Aucune offre. Explication : l'offre la moins chère est l'iPhone 17e à 869 €. | non |
| 150 €, neuf | Aucune offre. Explication : la moins chère est le REDMI 15 5G à 189 €. | non |
| 200 €, neuf, prix | **2 choix**, pas de troisième forcé : REDMI 15 5G (189 €) et REDMI 15C 5G (199 €). | non |
| 250 €, neuf, une main, senior | 3 choix à 219 €, 203 € et 199 €. | non |
| 300 €, neuf, autonomie | Voir le parcours complet ci-dessus. | non |
| 327,50 €, neuf, sans Xiaomi | 3 téléphones REDMI et POCO (voir A4). | non |
| 327,50 €, sans Xiaomi, REDMI ni POCO | Aucune offre. Exclusion respectée. | non |
| 400 €, neuf ou reconditionné, photo, Android | REDMI Note 17 Pro 512 Go (399 €), POCO X8 Pro 256 Go (359 €), Galaxy A27 128 Go (379 €). | non |
| 500 €, neuf, jeux, Android, 256 Go minimum | POCO X8 Pro 512 Go (429 €), Note 17 Pro Max 512 Go (499 €), Note 17 Pro 512 Go (399 €). Tous au moins 256 Go. | non |
| 600 €, tous états, prix | REDMI 15 5G, 15C 5G et 17C 5G (189 € à 203 €). | non |
| 800 €, neuf, longévité, iPhone | Aucune offre. Explication : iPhone 17e à 869 €. Suggestion d'accepter Android. | non |
| 900 €, neuf ou reconditionné, photo | Xiaomi 17T Pro 1 To (849,90 €), POCO F9 Ultra (829,90 €), iPhone 17e (869 €, frais inclus). | non |
| 1 200 €, reconditionné, photo, iPhone | **2 choix** : iPhone 16 512 Go (1 159 €) et iPhone 16 Plus 128 Go (939 €), frais inclus. | non |

**Constats :**
- **Aucun téléphone au-dessus du budget** dans les 13 profils.
- **Moins de 3 résultats fiables :** la page affiche « Nos 2 choix » ou « Aucune offre », avec la raison et une suggestion. Elle ne complète jamais avec un modèle hors règle.
- **Pertinence :** les classements suivent la priorité choisie.
  - Autonomie : capacités de batterie décroissantes.
  - Jeux : POCO X8 Pro en tête avec un indice jeux de 78/100, contre 41 et 40.
  - Photo : stabilisation optique commune aux trois choix.
  - Les explications sont honnêtes, par exemple « Nos données ne permettent pas de départager leur qualité photo ».
  - Choix discutable : profil jeux, le Note 17 Pro Max (41/100, 499 €) passe devant le Note 17 Pro (40/100, 399 €) pour un point d'indice. L'écart est réel mais faible pour 100 € de plus.

## 3. Prix

**Offres de plus de 72 heures :**
- En ligne, les pages indiquent « relevées il y a moins de 3 jours ». Toutes les offres affichées datent du 3 décembre, 05:03 ou 05:04, heure de Paris.
- Aucune offre de plus de 72 heures n'existe en production aujourd'hui : la base est reconstruite à chaque déploiement. L'exclusion n'a donc pas pu être observée en ligne.
- Elle est démontrée par un test ajouté et exécuté, `tests/freshness.test.ts`, qui passe (3 sur 3) :
  - une offre de 71 h est gardée, une de 73 h est écartée ;
  - la limite SQL du catalogue est exactement 72 h avant l'heure courante.

**Variante, stockage et état :**
- **POCO X8 Pro 512 Go :** 429 € hors frais, « Variante relevée : Blanc 8 Go + 512 Go », relevé le 3 décembre à 05:04. Le relevé a retenu le coloris blanc, au même prix que le vert relevé le matin.
- **Galaxy S26 512 Go reconditionné :** « Variante relevée : Code SM5S942BZVHRFR ». Les frais de port sont indiqués comme calculés au panier.
- **Prix revérifiés chez les vendeurs (navigateur) :**
  - iPhone 16 neuf 128 Go : 1 019 €, « Livraison gratuite » ;
  - Xiaomi 17T 256 Go : 699,90 €, plus cher que le 512 Go à 599,90 € chez Xiaomi aussi ;
  - Xiaomi 18 Pro 256 Go : 1 403 € ;
  - Galaxy S25 Edge : « Dès 1 452,05 € ».
- Les 20 contrôles du matin restent valables (voir `docs/CONTROLE-PRIX-PHOTOS.md`).

**Liens marchands :**
- Les 57 adresses distinctes de `/api/prix` ont été ouvertes, avec une seconde d'intervalle. Les 57 répondent 200.
- Une seule redirection, celle du Galaxy S25 Edge (voir A3).

**Frais de livraison :**
- 10 modèles ont un total connu, frais inclus. Ce sont des iPhone vendus par Apple, livraison gratuite affichée.
- 30 modèles, chez Xiaomi et Samsung, sont affichés « hors frais · livraison à vérifier ».

## 4. Photographies

- **Photos marquées incorrectes :** elles ne sont pas visibles en ligne. La raison est que **les photos Wikimedia ne sont pas en ligne du tout** (voir A1). Sur les fiches iPhone 17 et iPhone 17e en production, il n'y a que l'illustration.
  - Le masquage lui-même a été vérifié en local (fiche Galaxy S26 sans la photo de gamme).
- **Visuels en ligne :** 56 images Icecat, toutes des Samsung, rattachées par code fabricant exact. Je les ai contrôlées une à une sur une planche :
  - 55 montrent bien le modèle annoncé, y compris les variantes FE, Plus, Ultra, Edge, Flip et Fold ;
  - 1 anomalie : Galaxy A23 5G (voir A2).
- **Mention « Illustration indicative »** présente sur toutes les fiches sans visuel autorisé, par exemple REDMI Note 15 5G et POCO X8 Pro.
- **Fiche POCO X8 Pro 512 Go :** conforme. Variante relevée affichée, illustration indicative.

## 5. Catalogue (chiffres réels)

| Indicateur | Nombre | Méthode |
|---|---|---|
| Smartphones visibles | **279** | Les 6 pages du catalogue en ligne, le plan du site et `/api/modeles` donnent le même nombre. Le bilan de l'étape A en comptait 281 : le Galaxy A57 5G et le POCO C95 Pro ne sont plus publics, faute d'offre. |
| Avec une photographie authentique | **56** | Cartes du catalogue en ligne avec une image non générique. Ce sont toutes des images Icecat (Samsung), dont 1 douteuse (A23 5G). |
| Avec un prix vérifié | **40** | Modèles présents dans `/api/prix` : capacité exacte, moins de 72 h, en stock. Dont **10** avec un total frais inclus. 8 autres fiches affichent un prix « à partir de » (Pixel) ou un dernier prix en rupture (REDMI Note 15), signalés comme tels. |
| Au moins 24 mois de correctifs documentés (jusqu'au 3 décembre 2028 au moins) | **46** par source officielle ou autorisée (17 Pixel, 29 Samsung) ; **52** toutes sources confondues | Calcul de l'étape A, sur la base locale reconstruite avec les mêmes sources, et limité aux 279 identifiants en ligne. Les 6 autres ont une échéance communautaire (endoflife.date). 16 fiches attendent ta décision sur la règle EPREL. |

## 6. Anomalies et corrections nécessaires

| # | Gravité | Anomalie | Correction proposée |
|---|---|---|---|
| A1 | **Haute** | Les photos Wikimedia (étape `media`) ne sont pas importées par la construction Vercel (`--only=brands,eol,editorial,specs,official,offers`). Mes rapports précédents comptaient ces photos, alors qu'elles n'existent qu'en local. Le compte « 7 sur 20 » est corrigé dans `CONTROLE-PRIX-PHOTOS.md` : il est de **4 sur 20** en ligne. | Décider si les photos libres contrôlées doivent être en ligne. Si oui : versionner une liste des photos validées (URL, auteur, licence) et l'importer à la construction, sans interroger Wikimedia à chaque déploiement. |
| A2 | Moyenne | Galaxy A23 5G : l'image Icecat est un visuel graphique « A 23 », pas une photo du téléphone. | Marquer cette image « incorrecte » dans `/admin`. La fiche reviendra à l'illustration indicative. |
| A3 | Basse | Galaxy S25 Edge : le lien redirige vers la page d'achat commune « Galaxy S25 Ultra \| Edge ». Le prix (dès 1 452,05 €) y figure, mais la capacité 512 Go n'y est pas lisible. | Signaler la capacité comme « à vérifier » quand la page vendeur redirige vers une autre adresse, ou suivre la nouvelle adresse dans l'import Samsung. |
| A4 | Basse | Exclure « Xiaomi » n'exclut pas REDMI et POCO, qui sont des marques distinctes dans le filtre. Les cartes affichent pourtant « Vendu par Xiaomi ». | Dans le questionnaire, regrouper Xiaomi, REDMI et POCO sous « Xiaomi (dont REDMI, POCO) », ou l'indiquer à côté du choix. |
| A5 | Basse | Galaxy S26 : aucune image en ligne. Son offre actuelle porte un code reconditionné (SM5…) que l'import Icecat ne reconnaît pas. | Garder en base le dernier code neuf connu pour l'import Icecat, indépendamment de l'offre du jour. |
| A6 | Basse | La mention « visuel du modèle » n'apparaît pas dans le bloc reconditionné de la fiche quand le total est inconnu, ce qui est le cas de toutes les offres Samsung. Elle n'apparaît que dans le bloc « offre vérifiée ». Les cartes de recommandation l'affichent bien. | Ajouter la même phrase dans le bloc « frais à vérifier ». |
| A7 | Observation | Entre 200 € et 600 €, aucune des recommandations n'a de total connu : Xiaomi et Samsung n'affichent pas leurs frais. Certaines respectent le budget « si les frais ne dépassent pas 1 € ». | Rien à changer à la règle. Un flux marchand (Awin) ou une source de frais autorisée réglera ce point. |
| A8 | Observation | Les cartes du catalogue n'affichent « Correctifs jusqu'en … » que pour 22 modèles, alors que 52 ont une échéance en base. | À examiner pendant l'étape B. |

Aucune donnée n'a été supprimée. L'étape C n'a pas été lancée. Seul ajout de code : le test `tests/freshness.test.ts`.
