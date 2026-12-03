# PickJust — Audit du catalogue (3 décembre 2026)

Audit en lecture seule : aucune donnée modifiée, aucun fichier du site changé.

## 1. Ce qui existe réellement

### Base de données
- **Pas de Supabase.** Le projet n'en contient aucune trace (ni dépendance, ni clé, ni appel).
- La base est un fichier **SQLite** (`data/catalog.db`). Elle est **reconstruite à chaque déploiement Vercel** à partir des fichiers versionnés `data/sources/*.json` et des relevés officiels.
- Sur Vercel, la base est **en lecture seule** : le site ne peut rien y écrire.
- Conséquence : les données à conserver sont dans `data/sources/` et dans Git, pas dans la base. Aucune donnée n'est perdue tant que ces fichiers sont gardés.

### Tables
| Table | Rôle |
|---|---|
| `brands`, `series`, `models` | Marque → gamme → modèle. Un 4G et un 5G sont deux fiches. |
| `configs` | Variante stockage / RAM d'un modèle. |
| `specs` | Caractéristiques, avec source, date et niveau (`officiel`, `autorise`, `editorial`). |
| `support` | Mises à jour et correctifs de sécurité, avec source et niveau. |
| `media` | Photos, avec licence, auteur, source et qualité (`detoure` ou `photo`). |
| `offers` | Offres datées par capacité : vendeur, stock, livraison, conditions, contrôle de variante. |
| `product_ids` | Codes produit (MPN / EAN) par modèle et capacité. |
| `catalog_audit` | Décision de publication par fiche, avec preuves (5G, présence en France). |
| `press_reviews`, `market_observations`, `import_runs` | Avis de tests, observations de marché, journal des imports. |

### Sources
- **Caractéristiques :**
  - fiches constructeur (Apple, Samsung, Xiaomi, Google, OPPO, HONOR, realme) ;
  - Open Icecat ;
  - étiquette énergie européenne EPREL ;
  - saisie éditoriale sourcée.
- **Photos :** Wikimedia Commons (licences libres) et Open Icecat (visuels fournis par le fabricant).
- **Prix :** boutiques officielles relevées chaque jour (Apple, Apple reconditionné, Samsung, Xiaomi, Google Store).
- **Awin :** `scripts/feeds.ts` sait déjà lire un flux Awin « Create-a-Feed ». Il est inactif tant que `MERCHANT_FEEDS` n'est pas défini.

### Règle de publication actuelle
Une fiche est publique si deux preuves sont réunies :
1. la variante exacte est 5G (fiche constructeur ou Icecat du code exact) ;
2. elle est vendue en France depuis 2023.

Le prix n'est pas exigé : `publishOnlyPriced: false`. Cette règle est appliquée partout : catalogue, recherche, fiches, comparateur et recommandations.

## 2. Chiffres actuels

**424 modèles en base :**
- 281 publiés ;
- 87 avec une preuve manquante ;
- 56 en 4G uniquement.

Sur les **281 publiés**, voici ce qui passerait chacune des nouvelles conditions :

| Condition demandée | Fiches conformes | Fiches non conformes |
|---|---|---|
| Nom, marque, variante 5G identifiés | 281 | 0 |
| 5 caractéristiques clés présentes (puce, écran, batterie, RAM, photo) | 239 | 42 |
| Au moins une configuration stockage / RAM | 200 | 81 |
| Date de sortie connue | 183 | 98 |
| Date de sortie d'une source officielle ou éditoriale sourcée | 111 | 170 |
| Photo du modèle exact | 100 | **181** |
| Politique de mises à jour documentée (source officielle ou autorisée) | 70 | 211 |
| ≥ 24 mois de correctifs de sécurité annoncés | 48 | **233** |
| **Toutes les conditions à la fois** | **8** | 273 |

Autres constats :
- 4 fiches publiées ont déjà dépassé leur fin de support de sécurité. Le site l'indique, mais elles restent visibles.
- 25 fiches publiées ont moins de 24 mois de support restant.
- Les photos ne sont rattachées qu'au modèle. Elles n'ont **ni couleur, ni capacité** (0 photo sur 303 a une couleur). Aucune photo n'est partagée entre deux modèles.
- 106 configurations n'ont pas de RAM renseignée.
- Les recommandations n'utilisent aujourd'hui que **46 modèles** : ceux qui ont un prix fiable.

## 3. Problèmes détectés

1. **Le nouveau cahier des charges rendrait le site presque vide.** Appliquées telles quelles, les conditions ne laissent que 8 téléphones publiés et 0 à 8 recommandables.
   - Le frein principal est le support de 24 mois documenté : beaucoup de constructeurs ne le publient pas modèle par modèle.
   - Le deuxième frein est la photo exacte.
2. **Prix et recommandations sont en conflit.**
   - Le cahier demande qu'un téléphone sans prix ne soit pas exclu automatiquement.
   - Mais « dans ton budget » exige un prix vérifiable : on ne peut pas affirmer qu'un téléphone tient dans 400 € sans prix.
   - Le moteur ne prend donc que les modèles avec une offre fiable, et la règle « dans ton budget » ne doit pas changer.
3. **Il n'y a pas d'états PENDING, REVIEW ou REJECTED distincts.** `catalog_audit` connaît seulement trois décisions :
   - « publiée » ;
   - « preuve manquante » (≈ PENDING) ;
   - « 4G uniquement », « doublon », « hors périmètre » (≈ REJECTED).
   Il n'existe aucun état « à vérifier » pour les données contradictoires.
4. **Il n'y a pas de validation manuelle de la publication.** La publication est entièrement automatique, une fois les preuves présentes.
5. **Il n'y a pas de tableau de bord d'administration.**
   - Les compteurs existent en partie sur `/couverture`.
   - Rien ne liste, fiche par fiche, ce qui manque.
6. **Photos sans variante.** Faute de couleur enregistrée, on ne peut pas garantir qu'une photo correspond à la couleur proposée.
7. **Des dates de sortie viennent de sources « communautaires »** : 72 fiches publiées ont une date non vérifiée par une source officielle.

Points déjà conformes :
- **Prix.** Rien n'est inventé. Une offre est écartée si :
  - elle a plus de 7 jours ;
  - le produit est en rupture ;
  - elle est soumise à une condition (reprise, forfait, code) ;
  - sa capacité n'est pas confirmée ;
  - sa page vendeur ne correspond pas.
  Les prix indisponibles sont signalés.
- **Illustrations.** Elles sont légendées « Illustration indicative — aucun visuel autorisé disponible ».
- **Valeurs manquantes.** Elles affichent « non renseigné », jamais une valeur fictive.
- **Commissions.** Elles n'entrent pas dans le score : aucun champ d'affiliation n'est lu par le moteur.

## 4. Propositions (aucune n'est destructive)

**Étape A — Statuts et tableau de bord, sans rien masquer**
- Ajouter un statut calculé PUBLISHED / PENDING / REVIEW / REJECTED par fiche, avec la liste précise des conditions manquantes. Il serait stocké dans `catalog_audit` (nouvelles colonnes, ajout seulement).
- Ajouter un fichier versionné `data/sources/validations.json` pour la validation manuelle. Une fiche n'est PUBLISHED que si toutes les conditions sont remplies **et** si elle est validée à la main dans ce fichier.
- Ajouter une page `/admin` réservée à l'ordinateur local (jamais déployée en ligne, donc sans mot de passe à gérer). Elle afficherait :
  - les compteurs par statut ;
  - les caractéristiques manquantes ;
  - les photos manquantes ;
  - le support non documenté ;
  - les modèles sans offre ;
  - un bouton « Valider » qui écrit dans `validations.json`.
- Cette étape ne change rien sur le site public : elle permet de mesurer et de corriger.

**Étape B — Fiabiliser les données**
- Ajouter une couleur, et éventuellement une capacité, aux photos.
- Ajouter un statut REVIEW quand deux sources se contredisent (date, RAM, puce).
- Compléter les politiques de support depuis les pages officielles des constructeurs (Samsung, Google, Apple, Xiaomi, OPPO, HONOR, realme publient des engagements).

**Étape C — Activer le filtrage public**
- Le site n'afficherait que les fiches PUBLISHED, quand leur nombre est suffisant. Le basculement se fait par un seul réglage dans `catalog-policy.json` et peut être annulé.
- Ce que deviennent les autres fiches :
  - elles restent en base et dans les sources, jamais supprimées ;
  - leurs pages répondent « introuvable » ;
  - elles sortent du plan du site.

**Prix et Awin**
- Réutiliser la table `offers` telle quelle. Elle a déjà vendeur, source, date, conditions, capacité et contrôle de variante.
- Ajouter seulement `merchant_program` (ex. `awin:12345`) et `feed_checked_at`, pour tracer l'origine du flux.
- Le score de recommandation continuera à ignorer ces champs. Un test automatique le vérifiera.

## 5. Décisions à prendre

1. **Rigueur de publication.** Appliquer toutes les conditions (≈ 8 fiches aujourd'hui), ou les activer par étapes (recommandé : étape A d'abord, filtrage public seulement après enrichissement) ?
2. **Recommandations sans prix.** Garder la règle actuelle (seuls les modèles avec un prix vérifié sont recommandés dans un budget), ou afficher en plus un téléphone pertinent « prix non relevé », hors budget garanti ?
3. **Tableau de bord.** Local uniquement (recommandé, sans compte ni mot de passe), ou en ligne protégé par un mot de passe stocké dans Vercel ?
