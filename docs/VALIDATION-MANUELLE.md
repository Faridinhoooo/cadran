# Préparation de la validation manuelle et de la candidature Awin

Date : 2026-12-03.

**État du dépôt**
- Les commits `ce58123` et `a9351a5` sont déployés en production.
- Les corrections décrites ici sont dans un commit local, **non poussé**.

**Ce qui n'a pas changé**
- L'étape C n'est pas lancée. `catalog-policy.json` est inchangé (`publishOnlyPriced: false`) et aucun filtrage public par statut n'existe dans le code.
- Aucune donnée n'a été supprimée et aucune dépense engagée.

## 1. Vérification du déploiement (production)

- Vercel : déploiement de `a9351a5` terminé (statut « success »).
- Le catalogue public compte toujours **279 fiches** dans le plan du site. Il n'est pas réduit aux fiches validées.
- `/admin` répond 404 en production.
- Nouvelles données visibles en ligne :
  - date officielle du Galaxy S25 Edge (30 mai 2025) ;
  - période de lancement du REDMI Note 17 5G (septembre 2026) ;
  - niveau « Sources concordantes » sur le POCO X8 ;
  - échéance Xiaomi Security Center (27 août 2032) ;
  - engagement EPREL du Note 17, obtenu grâce au nouveau code ;
  - « frais inclus · livraison gratuite » ;
  - photos libres avec leur licence (iPhone 17e, CC BY-SA 4.0).

## 2. Import automatique au build Vercel

J'ai fait deux reconstructions complètes sur une copie propre du dépôt (sans base, sans `.next`), avec `npm run vercel-build` et `VERCEL=1`. Les deux ont réussi (code 0) sans aucune intervention manuelle.

Le journal de la seconde montre que chaque nouvelle source est importée :

| Étape | Résultat |
|---|---|
| Échéances Xiaomi Security Center | 88 fiches |
| Dates des communiqués officiels | appliquées (37 entrées versionnées) |
| **Nouveau** — échéances PSTI OPPO et OnePlus | 47 fiches |
| **Nouveau** — codes réglementaires OPPO (CPH…) relevés sur les pages officielles | 44 codes |
| EPREL (codes Xiaomi, Google, OPPO) | 487 valeurs, contre 408 avant |
| Relevés officiels | 549 champs, dont les puces des Galaxy A26, A36, A37 et A57 |
| Photos libres | 6 |
| Contrôle qualité | 97 offres récentes, 424 modèles |

## 3. Écart entre 23 et 24 fiches prêtes

La base locale et une base reconstruite à neuf différaient sur trois fiches. Aucune règle n'était en cause.

- **Galaxy S25 et S26 : prêts seulement sur la base neuve.**
  - En local, ces fiches portent encore une photo Commons marquée « incorrecte » : la photo chinoise du S25 et la photo de gamme du S26. Elles proviennent de l'étape `media`, qui ne tourne pas sur Vercel.
  - Une photo signalée encore rattachée met la fiche en REVIEW.
  - Sur Vercel, ces photos ne sont jamais importées. Les fiches gardent leur rendu fabricant Icecat, plus, pour le S26, une photo libre validée.
- **Galaxy A17 5G : prêt seulement en local.**
  - Sa preuve de vente en France et sa capacité venaient uniquement d'une offre Samsung relevée en local.
  - Le jour de la reconstruction, Samsung ne la listait pas. Faute d'offre, la fiche perdait la preuve France et la variante.

**Correction faite :** l'absence d'offre ne bloque plus la validation technique.
- Une preuve France versionnée a été ajoutée pour les A17, A37 et A57 : les communiqués Samsung France.
- Les capacités de la fiche Icecat du code exact sont reprises quand un modèle n'a aucune variante.
- Avec les quatre puces ajoutées, la base reconstruite à neuf compte maintenant **29 fiches prêtes**.

## 4. Processeurs des Galaxy A26, A36, A37 et A57

| Modèle | Processeur | Source officielle |
|---|---|---|
| Galaxy A57 5G | Exynos 1680 (4 nm) | [Samsung Belgique, assistance](https://www.samsung.com/be_fr/support/mobile-devices/what-are-the-differences-between-the-galaxy-a57-5g-and-a37-5g/) |
| Galaxy A37 5G | Exynos 1480 (4 nm) | même page |
| Galaxy A36 5G | Snapdragon 6 Gen 3 | [Samsung Newsroom Indonésie, 21-03-2025](https://news.samsung.com/id/upgrade-ke-galaxy-a36-5g-performa-maksimal-dengan-snapdragon-6-gen-3) |
| Galaxy A26 5G | Exynos 1380 | [Samsung Newsroom Indonésie, 10-04-2025](https://news.samsung.com/id/galaxy-a26-5g-resmi-hadir-di-indonesia-jadi-awesome-buat-main-free-fire) |

- Icecat ne donne que la famille (« Samsung Exynos », « Snapdragon ») et les fréquences. Pour le A26 et le A36, ces informations concordent avec la puce nommée par Samsung.
- Réserve : le A26 existe en Exynos 1280 en Amérique latine. La référence européenne SM-A266B est l'Exynos 1380 « global ».
- Ces valeurs remplacent des saisies éditoriales, jamais une valeur officielle. Un test couvre cette règle.

## 5. Photographies des Galaxy S25 et S26

- **S26 :** photo réelle libre disponible : *Galaxy S26.jpg* (Kyu3a, CC BY-SA 4.0), déjà validée. Le rendu Icecat porte le texte « Galaxy S26 » : c'est un visuel marketing, pas une photo.
- **S25 : aucune photo authentique européenne libre trouvée.** Les fichiers Commons écartés :
  - *Galaxy S25 Black.png* : dessin vectoriel, écran noir ;
  - *20250124 삼성 갤럭시 s25.jpg* : modèle coréen SM-S931N, qui affiche ses numéros IMEI ;
  - captures d'une vidéo chinoise.
- Le S25 reste illustré par le rendu fabricant Icecat. **Awin pourrait fournir une image marchande** une fois le flux Samsung disponible.

## 6. Politiques de support OPPO, OnePlus, HONOR et Nothing

- **OPPO et OnePlus : résolu.** Les deux marques publient, au titre de la loi britannique PSTI, la date de fin des correctifs de chaque modèle. Ces dates sont versionnées dans `data/sources/psti-security-eol.json` : 33 fiches OPPO et 14 OnePlus, rattachées explicitement par identifiant. Sources : [oppo.com/uk/psti](https://www.oppo.com/uk/psti/), [oneplus.com/uk/psti](https://www.oneplus.com/uk/psti).
  - Résultat : 38 fiches visibles ont une échéance officielle.
  - 12 fiches visibles sont rejetées par la règle des 24 mois. Elles étaient « en attente » faute de source.
    - OPPO : A78 5G, A80 5G, Reno10, Reno12, Reno12 Pro, Reno12 F 5G, Reno12 FS 5G.
    - OnePlus : 11, 12R, Nord 3, Nord CE3 Lite, Open.
  - L'engagement de versions communautaire n'est plus repris sur ces lignes, pour ne pas paraître vérifié.
  - Non repris faute de correspondance certaine : OPPO A6, A6k 5G, A5 (4+128/6+128). Les Reno14, Reno15 et Reno15 Pro sont absents de la page.
  - **Mise à jour du 3 décembre 2026 (après 08ed375) :** chaque code britannique a été recherché dans une source européenne. Résultat : 34 entrées appliquées (31 OPPO, 3 OnePlus) et 13 déplacées dans `non_retenus`, plus appliquées : OPPO Reno12 F 5G et Reno11 F ; OnePlus Nord 5, Nord CE5, 13, 13R, Nord CE4 Lite, 12, Open, 12R, 11, Nord 3 et Nord CE3 Lite. Les chiffres ci-dessus datent d'avant cette correction. Détail dans [CANDIDATURE-AWIN.md](CANDIDATURE-AWIN.md), section 0.
- **OPPO, rattachement EPREL :** les pages Caractéristiques d'OPPO France affichent le code CPH. Il est maintenant relevé automatiquement : 13 modèles OPPO ont un engagement EPREL de mises à jour (5 ou 6 ans).
- **HONOR : pas d'échéance datée publiée.** La page des bulletins de sécurité classe seulement les modèles par fréquence de correctifs (mensuelle, bimestrielle, trimestrielle). Le chiffre de 6 ans pour la série 600 ne vient que de la presse : il n'est pas retenu. Les codes HONOR d'EPREL (PNM-N49, MRK-NX1…) ne figurent sur aucune page française consultée.
- **Nothing : pas d'échéance officielle trouvée.** « 6 ans de correctifs » pour les Phone (4a) ne vient que de la presse. Le rattachement EPREL est impossible : les codes (A069, A069P, A009P, A001T) ne figurent pas sur les pages officielles consultées. Les Phone (4a) et (4a) Pro déclarent la même batterie, on ne peut donc pas les départager.

## 7. Règles vérifiées

- **Une absence d'offre ne bloque pas la validation technique.**
  - Le test `validation.test.ts` publie une fiche complète sans aucune offre.
  - Sur les 29 fiches prêtes, 16 n'ont pas de prix vérifié.
- **Un prix vérifié reste obligatoire pour les trois recommandations.**
  - Le moteur ne lit que les offres fiables : en stock, relevées depuis moins de 72 h, capacité confirmée.
  - Les tests `budget.test.ts` et `scenarios.test.ts` le vérifient (offre expirée, indisponible ou à prix conditionnel : jamais recommandée). Rien n'a été modifié.

## 8. Les 29 fiches prêtes pour la validation manuelle

Elles ont été relevées sur la base reconstruite à neuf comme sur Vercel, avec les offres du 03/12/2026.
- Les 23 fiches annoncées précédemment y sont toutes. Le Galaxy A17 5G y figure grâce à la correction du point 3.
- S'ajoutent : Galaxy S25 et S26 (voir point 3), et Galaxy A26, A36, A37 et A57 (voir point 4).

**À propos des prix**
- La tranche suit le prix vérifié le plus bas.
- Pour quatre modèles (Z Flip7, S25 Ultra, S26, Z Fold7), ce prix est celui d'une offre **reconditionnée** de Samsung : aucune offre neuve n'était en vente.
- Les fiches « sans prix vérifié » peuvent être validées, mais n'entrent pas dans les trois recommandations.

## Répartition par tranche de budget (prix vérifié le plus bas, neuf)

| Tranche | Nombre | Modèles |
|---|---|---|
| 400 à 600 € | 1 | Galaxy A37 5G |
| 600 à 800 € | 1 | Galaxy S26 FE |
| 800 à 1 000 € | 2 | Galaxy S25, Galaxy Z Flip7 |
| plus de 1 000 € | 9 | Galaxy S25 Edge, Galaxy S25 Ultra, Galaxy S26, Galaxy S26 Ultra, Galaxy S26+, Galaxy Z Flip8, Galaxy Z Fold7, Galaxy Z Fold8, Galaxy Z Fold8 Ultra |
| sans prix vérifié | 16 | REDMI Note 15 5G, Galaxy A15 5G, Galaxy A17 5G, Galaxy A25 5G, Galaxy A26 5G, Galaxy A36 5G, Galaxy A56 5G, Galaxy A57 5G, Galaxy S24, Galaxy S24 FE, Galaxy S24 Ultra, Galaxy S24+, Galaxy S25 FE, Galaxy S25+, Galaxy Z Flip6, Galaxy Z Fold6 |
| **Total** | **29** | |

## Fiche par fiche

### Samsung Galaxy A37 5G
- RAM et stockage : 8 Go (fiche) + 256 Go
- Prix : 549 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/03/2032, soit 5 ans et 3 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2032-04-10
- Lancement : 2026-04-10 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant ; Samsung Belgique — assistance officielle (samsung.com/be_fr) — « Exynos 1480 (4nm) » (relevé le 2026-12-03)
- Réserves : Puce relevée sur la page d'assistance Samsung Belgique (comparatif A57 / A37).

### Samsung Galaxy S26 FE
- RAM et stockage : 8 Go (fiche) + 128 Go
- Prix : 799 € chez Samsung (128 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 30/09/2033, soit 6 ans et 9 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2033-09-04
- Lancement : 2026-09-04 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : aucune

### Samsung Galaxy S25
- RAM et stockage : 12 Go + 128 Go ; 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : 902,05 € chez Samsung (128 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2032, soit 5 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2032-02-03
- Lancement : 2025-02-07 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Photo : seul le rendu fabricant Icecat est affiché. La photo Commons d'un exemplaire chinois reste exclue, et aucune photo libre européenne n'a été trouvée.

### Samsung Galaxy Z Flip7
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : 989 € chez Samsung (reconditionné, 512 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2032, soit 5 ans et 7 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2032-07-25
- Lancement : 2025-07-25 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Seule une offre reconditionnée (Samsung) est en vente : aucun prix neuf vérifié.

### Samsung Galaxy S25 Ultra
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go ; 12 Go + 1 To
- Prix : 1 109 € chez Samsung (reconditionné, 256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2032, soit 5 ans et 1 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2032-02-03
- Lancement : 2025-02-07 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Seule une offre reconditionnée (Samsung) est en vente : aucun prix neuf vérifié.

### Samsung Galaxy S26
- RAM et stockage : 12 Go (fiche) + 512 Go
- Prix : 1 119 € chez Samsung (reconditionné, 512 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant)) ; photo Wikimedia Commons, CC BY-SA 4.0, auteur Kyu3a
- Sécurité : jusqu'au 28/02/2033, soit 6 ans et 2 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2033-03-06
- Lancement : 2026-03-11 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Le rendu Icecat porte le texte « Galaxy S26 » : visuel marketing. Une photo réelle libre (Commons) est aussi disponible. date de lancement mondial (la France n'est pas nommée dans le communiqué) Seule une offre reconditionnée (Samsung) est en vente : aucun prix neuf vérifié.

### Samsung Galaxy Z Flip8
- RAM et stockage : 12 Go (fiche) + 256 Go ; 12 Go (fiche) + 512 Go
- Prix : 1 299 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2033, soit 6 ans et 7 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2033-08-07
- Lancement : 2026-08-07 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : aucune

### Samsung Galaxy S26+
- RAM et stockage : 12 Go (fiche) + 256 Go ; 12 Go (fiche) + 512 Go
- Prix : 1 369 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 28/02/2033, soit 6 ans et 2 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2033-03-06
- Lancement : 2026-03-11 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué)

### Samsung Galaxy S25 Edge
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : 1 452,05 € chez Samsung (512 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/05/2032, soit 5 ans et 5 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2032-05-29
- Lancement : 2025-05-30 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué)

### Samsung Galaxy S26 Ultra
- RAM et stockage : 16 Go (fiche) + 256 Go ; 16 Go (fiche) + 1 To
- Prix : 1 569 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 28/02/2033, soit 6 ans et 2 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2033-03-06
- Lancement : 2026-03-11 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué)

### Samsung Galaxy Z Fold7
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go ; 12 Go + 1 To
- Prix : 1 569 € chez Samsung (reconditionné, 256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2032, soit 5 ans et 7 mois restants (Samsung France — fiche produit (« Mise à jour de sécurité jusqu'au »))
- Mises à jour système : Jusqu'à 2032-07-25
- Lancement : 2025-07-25 (officiel)
- Sources des caractéristiques : Samsung France — fiche produit (samsung.com/fr) ; Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Seule une offre reconditionnée (Samsung) est en vente : aucun prix neuf vérifié.

### Samsung Galaxy Z Fold8
- RAM et stockage : 12 Go (fiche) + 256 Go
- Prix : 1 999 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2033, soit 6 ans et 7 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2033-08-07
- Lancement : 2026-08-07 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : aucune

### Samsung Galaxy Z Fold8 Ultra
- RAM et stockage : 12 Go (fiche) + 256 Go
- Prix : 2 199 € chez Samsung (256 Go, relevé le 03/12/2026, livraison gratuite)
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2033, soit 6 ans et 7 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2033-08-07
- Lancement : 2026-08-07 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : aucune

### Samsung Galaxy A15 5G
- RAM et stockage : 4 Go + 128 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2029, soit 2 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2027-12-11
- Lancement : 2024-02 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A17 5G
- RAM et stockage : 4 Go + 128 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/08/2031, soit 4 ans et 8 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-08-27
- Lancement : 2025-08 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A25 5G
- RAM et stockage : 6 Go (fiche) + 128 Go ; 6 Go (fiche) + 256 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2029, soit 2 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2027-12-11
- Lancement : 2023-12-11 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A26 5G
- RAM et stockage : 6 Go (fiche) + 128 Go ; 6 Go (fiche) + 256 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : au moins jusqu'au 20/06/2030, soit 3 ans et 6 mois au minimum (borne légale EPREL)
- Mises à jour système : Jusqu'à 2031-03-28
- Lancement : 2025-03-28 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Samsung Newsroom Indonesia — communiqué officiel (news.samsung.com/id) — communiqué du 10-04-2025 ; concordant avec la fiche Icecat du code européen SM-A266B (famille Samsung Exynos, 8 cœurs, 2,4 GHz) ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Puce : communiqué Samsung Indonésie, concordant avec la fiche Icecat du code européen (famille et fréquences). date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A36 5G
- RAM et stockage : 8 Go (fiche) + 128 Go ; 8 Go (fiche) + 256 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/03/2031, soit 4 ans et 3 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-03-28
- Lancement : 2025-03-28 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Samsung Newsroom Indonesia — communiqué officiel (news.samsung.com/id) — communiqué du 21-03-2025 ; concordant avec la fiche Icecat du code européen SM-A366B (famille Snapdragon, 8 cœurs, 2,4 / 1,8 GHz) ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Puce : communiqué Samsung Indonésie, concordant avec la fiche Icecat du code européen (famille et fréquences). date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A56 5G
- RAM et stockage : 8 Go + 128 Go ; 8 Go + 256 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : au moins jusqu'au 20/06/2030, soit 3 ans et 6 mois au minimum (borne légale EPREL)
- Mises à jour système : Jusqu'à 2031-03-28
- Lancement : 2025-03-28 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy A57 5G
- RAM et stockage : 12 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/03/2032, soit 5 ans et 3 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2032-04-10
- Lancement : 2026-04-10 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant ; Samsung Belgique — assistance officielle (samsung.com/be_fr) — « Performance : Exynos 1680 (4nm) » (relevé le 2026-12-03)
- Réserves : Puce relevée sur la page d'assistance Samsung Belgique (comparatif A57 / A37). Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S24
- RAM et stockage : 8 Go + 128 Go ; 8 Go + 256 Go ; 8 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2031, soit 4 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-01-24
- Lancement : 2024-01-31 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S24 FE
- RAM et stockage : 8 Go + 128 Go ; 8 Go + 256 Go ; 8 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/10/2031, soit 4 ans et 10 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-09-26
- Lancement : 2024-09-26 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S24 Ultra
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go ; 12 Go + 1 To
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2031, soit 4 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-01-24
- Lancement : 2024-01-31 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S24+
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2031, soit 4 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-01-24
- Lancement : 2024-01-31 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : date de lancement mondial (la France n'est pas nommée dans le communiqué) Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S25 FE
- RAM et stockage : 8 Go + 128 Go ; 8 Go + 256 Go ; 8 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 30/09/2032, soit 5 ans et 9 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2032-09-04
- Lancement : 2025-09-04 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy S25+
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/01/2032, soit 5 ans et 1 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2032-02-03
- Lancement : 2025-02-07 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy Z Flip6
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2031, soit 4 ans et 7 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-07-24
- Lancement : 2024-07-24 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### Samsung Galaxy Z Fold6
- RAM et stockage : 12 Go + 256 Go ; 12 Go + 512 Go ; 12 Go + 1 To
- Prix : Aucune offre relevée
- Photo : rendu fabricant via Open Icecat (Open Icecat (contenu fourni par le fabricant))
- Sécurité : jusqu'au 31/07/2031, soit 4 ans et 7 mois restants (Open Icecat — « Terme de la mise à jour de sécurité » (donnée fabricant))
- Mises à jour système : Jusqu'à 2031-07-24
- Lancement : 2024-07-24 (officiel)
- Sources des caractéristiques : Open Icecat — données fournies par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.

### REDMI Note 15 5G
- RAM et stockage : 6 Go + 128 Go ; 8 Go + 256 Go
- Prix : Aucun prix vérifié (dernier relevé : 219 € chez Xiaomi, indisponible)
- Photo : photo Wikimedia Commons, CC BY-SA 4.0, auteur Maksdroider
- Sécurité : jusqu'au 15/01/2032, soit 5 ans et 1 mois restants (Xiaomi Security Center — Product Software Support Information)
- Mises à jour système : 5 ans minimum (EPREL)
- Lancement : 2026-01 (officiel)
- Sources des caractéristiques : Xiaomi France — caractéristiques (mi.com/fr) ; Étiquette énergie UE (EPREL) — valeurs déclarées par le fabricant
- Réserves : Pas de prix vérifié : la fiche peut être publiée mais ne peut pas figurer dans les trois recommandations.


## 9. Pour la candidature Awin

- **Le plus grand bénéfice d'un flux marchand :** 16 fiches prêtes sans prix vérifié, dont toute la gamme Galaxy A, les S24 et S25 FE/+, les Z6 et le REDMI Note 15 5G.
- **Images marchandes possibles :**
  - Galaxy S25 ;
  - les 7 modèles REDMI et POCO de 200 à 400 € encore sans photo : Redmi 17 5G, 17C 5G, 13C 5G, POCO X8, X8 Pro, REDMI Note 17 5G et Note 17 Pro 5G.
- **Rapprochement :** par EAN ou référence fabricant (`product_ids`, schémas `gtin` et `mpn`), jamais par nom. Les codes réglementaires OPPO (`regulatory`) ne servent qu'à EPREL.
