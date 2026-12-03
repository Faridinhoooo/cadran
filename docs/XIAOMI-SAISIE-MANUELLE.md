# Xiaomi, REDMI, POCO : accès automatisé arrêté, saisie manuelle et remplacement par des flux autorisés

Mis à jour le 3 décembre 2026.

## 1. Constat

- Le 3 décembre 2026, mi.com renvoie **403 « Access Denied »** à notre robot identifié (`PickJustCatalogBot/1.0 (+https://pickjust.fr/contact)`). Le refus vaut pour robots.txt, les pages produit et les pages d'achat.
- Jusqu'à cette date, les imports passaient outre ce refus en se présentant comme un navigateur Chrome. Pour le service de produits Xiaomi, ils ajoutaient aussi un en-tête Referer mi.com.
- D'autres sites étaient interrogés avec la même identité de navigateur : Apple, Samsung, Google Store, OPPO, HONOR, realme, ASUS et Recommerce.
  - Le même jour, chacun a répondu 200 à notre robot identifié, de même que les pages d'aide Apple et Google, l'ANFR et le Samsung Security Center.
  - Pour ces sites, il n'y avait donc pas de refus à contourner. Ils sont désormais interrogés sous l'identité du robot.

## 2. Imports concernés et données qui en dépendaient

| Import (avant) | Requêtes | Données produites | Devenir |
|---|---|---|---|
| `importXiaomi` (`scripts/import.ts`, étape offers) | liste schema.org de mi.com/fr, service `ams-go.buy.mi.com` | offres Xiaomi Store (prix et stock par variante) ; création des fiches vendues ; preuve « Vendu par Xiaomi en France » | **supprimé**. Les prix ne sont pas archivés. |
| `importRedmiInventory` (`scripts/import.ts`, étape official) | pages produit et « caractéristiques » des REDMI de `redmi-fr.json` | fiches REDMI, caractéristiques, capacités, preuve « Page produit Xiaomi France » | **supprimé** et remplacé par l'archive |
| `importXiaomiSpecs` + durée de sécurité (`scripts/official.ts`) | pages « caractéristiques » et produit mi.com/fr | caractéristiques officielles, capacités, RAM, durée de mises à jour annoncée | **supprimé** et remplacé par l'archive |
| `xiaomiStore` (`scripts/proofs.ts`, outil local) | service `ams-go.buy.mi.com` | preuves France dans `catalog-proofs.json` | **désactivé** |
| Vérification des variantes (`scripts/import.ts`) | pages des offres | contrôle capacité/prix | mi.com n'est plus interrogé (pas d'offre Xiaomi) |

**Non concernés :**
- `xiaomi-security-eol.json` (Xiaomi Security Center) : fichier versionné, relevé à la main, sans requête automatique.
- `xiaomi-eprel-codes.json` : numéros de modèle tirés des étiquettes énergie et des fiches produit, en fichiers PDF.
- L'API EPREL.

### Ce qui est conservé : `data/sources/xiaomi-archive.json`

- **Contenu :** 88 modèles Xiaomi, REDMI et POCO ; 1 505 valeurs de caractéristiques ; 143 capacités ; 52 mentions de commercialisation en France. Chaque valeur garde sa page source mi.com et sa date de relevé.
- **Aucun prix**, aucun stock, aucune photo.
- **Comportement :**
  - L'archive est rechargée à chaque build (`scripts/xiaomi-archive.ts`). Aucune fiche n'est supprimée.
  - Une valeur saisie à la main et vérifiée, ou venue d'une autre source officielle, n'est jamais écrasée. Seule une saisie éditoriale l'est, comme le faisait déjà l'ancien import.
- **Réserve :** ces relevés ont été obtenus avec une identité de navigateur. Leur conservation est **transitoire**, le temps que tu les confirmes à la main (section 3) ou qu'un flux autorisé les remplace (section 4). Tu peux aussi décider de les retirer. Le fichier est versionné, donc la décision est réversible.

### Prix

- Sans offre Xiaomi, ces fiches n'ont plus de **prix actuel**. Elles ne peuvent donc pas figurer dans les 3 recommandations « dans ton budget ».
- L'historique des prix (`price-history.json`) est conservé. Au-delà de 3 jours sans relevé, l'encadré affiche « Dernier prix relevé le … : ce n'est pas un prix actuel ». Il ne compare plus ce prix à « aujourd'hui ».

## 3. Les 20 fiches publiées dont la vente en France reposait sur mi.com

Le compte annoncé jusqu'ici était de 19. Il y en a en fait **20**, et les 20 pages ont répondu 403 le 3 décembre.

Pour chaque fiche, il y a deux pages officielles :
- page d'achat : `https://www.mi.com/fr/product/<identifiant>/buy/` ;
- caractéristiques : `https://www.mi.com/fr/product/<identifiant>/specs/`.

L'identifiant est celui de la première colonne. La référence est le numéro de modèle européen (étiquette énergie ou fiche produit). Le « premier relevé » est la date du premier relevé automatique de la vente en France.

| Fiche (identifiant) | Référence | Premier relevé | Capacités archivées (RAM + stockage) | Date de lancement |
|---|---|---|---|---|
| REDMI 15C 5G (`redmi-15c-5g`) | 2508CRN2BE | 25-11-2026 | 4+128, 4+256 | **manquante** |
| REDMI 15 5G (`redmi-15-5g`) | 25057RN09E | 25-11-2026 | 4+128, 8+256 | **manquante** |
| REDMI 13C 5G (`redmi-13c-5g`) | **inconnue** | 25-11-2026 | 4+128, 8+256 | **manquante** |
| REDMI 17C 5G (`redmi-17c-5g`) | 2607FRNEAG | 24-11-2026 | 4+128 | 2026-08 |
| REDMI 17 5G (`redmi-17-5g`) | 26062RN92G | 24-11-2026 | ?+128, ?+256 (**RAM manquante**) | 2026-08 |
| REDMI Note 15 5G (`redmi-note-15-5g`) | 25098RA98G | 25-11-2026 | 6+128, 8+256 | 2026-01 |
| REDMI Note 17 5G (`redmi-note-17-5g`) | 26081RA18G | 24-11-2026 | 6+128, 6+256 | 2026-09 |
| REDMI Note 14 Pro 5G (`redmi-note-14-pro-5g`) | 24090RA29G | 25-11-2026 | 12+256, 12+512 | 2025-01 |
| REDMI Note 15 Pro 5G (`redmi-note-15-pro-5g`) | 25080RABDG | 25-11-2026 | 8+256, 12+512 | 2026-01 |
| REDMI Note 15 Pro+ 5G (`redmi-note-15-pro-plus-5g`) | 2510ERA8BG | 25-11-2026 | 8+256, 12+512 | 2026-01 |
| REDMI Note 17 Pro 5G (`redmi-note-17-pro-5g`) | 2607DRA18G | 24-11-2026 | 6+256, 8+512 | 2026-09 |
| REDMI Note 17 Pro Max 5G (`redmi-note-17-pro-max-5g`) | 2609FRA74G | 24-11-2026 | 8+256, 8+512 | 2026-09 |
| POCO X8 (`poco-x8`) | 2607DPC18G | 24-11-2026 | 12+256 | 2026-09 |
| POCO X8 Pro (`poco-x8-pro`) | 2511FPC34G | 24-11-2026 | 8+256, 12+512 | 2026-03 |
| POCO F9 Pro (`poco-f9-pro`) | 26077PC53G | 24-11-2026 | 12+256, 12+512 | **manquante** |
| POCO F9 Ultra (`poco-f9-ultra`) | 2607APCA5G | 24-11-2026 | 12+256, ?+512, ?+1024 (**RAM partielle**) | **manquante** |
| Xiaomi 17T (`xiaomi-17t`) | 2602DPT53G | 24-11-2026 | 12+256, 12+512 | 2026-05 |
| Xiaomi 17T Pro (`xiaomi-17t-pro`) | 2602EPTC0G | 24-11-2026 | 12+256, ?+512, ?+1024 (**RAM partielle**) | **manquante** |
| Xiaomi 18 Pro (`xiaomi-18-pro`) | 2609BPN61G | 24-11-2026 | 12+256, 12+512 | 2026-11 |
| Xiaomi 18 Pro Max (`xiaomi-18-pro-max`) | 2611FPNFAG | 24-11-2026 | 12+256, 12+512 | 2026-11 |

### À récupérer à la main pour chaque fiche

Ce sont des captures ou des liens que tu consultes toi-même dans ton navigateur.

1. **Preuve de commercialisation en France.** Une capture de la page d'achat mi.com/fr datée du jour, montrant le nom exact du modèle et ses capacités. Elle confirme la mention archivée. Je l'enregistrerai comme « preuve historique de commercialisation », distincte de la disponibilité et du prix.
2. **Capacités et RAM.** Les combinaisons proposées (page d'achat ou page « caractéristiques »). C'est prioritaire pour REDMI 17 5G, POCO F9 Ultra et Xiaomi 17T Pro, dont la RAM manque pour certaines capacités.
3. **Identifiants produit (EAN/GTIN, ou référence fabricant)** par capacité et coloris, si tu les trouves (boîte, fiche produit, revendeur officiel). C'est **la condition pour qu'un flux Awin se rattache** à ces fiches : aujourd'hui aucune fiche Xiaomi n'a d'identifiant, donc aucune offre de flux ne pourrait s'y rattacher.
4. **Date de lancement**, seulement pour REDMI 15C 5G, REDMI 15 5G, REDMI 13C 5G, POCO F9 Pro, POCO F9 Ultra et Xiaomi 17T Pro. Elle peut venir d'un communiqué officiel Xiaomi ou de l'étiquette énergie (EPREL).
5. **Référence du REDMI 13C 5G**, inconnue à ce jour. Elle figure sur l'étiquette énergie ou la fiche produit.
6. **Prix :** ne le relève pas à la main pour l'affichage. Un prix noté à la main n'est valable que le jour du relevé, et le site ne le présenterait jamais comme actuel. Les prix doivent venir d'un flux autorisé (section 4).
7. **Photos :** l'autorisation de Xiaomi France reste nécessaire (demande déjà préparée). Aucune photo ne doit être tirée des captures.

Pour les autres fiches Xiaomi de l'archive (68), aucune action n'est urgente. Elles gardent leurs données archivées, et leur preuve France vient d'autres sources (Recommerce, ANFR…) ou de l'archive.

## 4. Remplacement progressif par des flux autorisés

1. **Candidature Awin** (en cours, voir `docs/CANDIDATURE-AWIN.md`). Une fois acceptée, cherche dans l'espace éditeur Awin les programmes qui vendent ces modèles en France (Xiaomi, si la marque y est présente, ou des enseignes généralistes). Je ne présume pas de leur présence.
2. **Branchement du flux.** Ajoute la variable privée `MERCHANT_FEEDS` (avec `AWIN_API_TOKEN` pour le flux enrichi) dans Vercel **et** dans les secrets GitHub du relevé quotidien. L'import `scripts/feeds.ts` est déjà prêt : rattachement par EAN ou référence exacte uniquement, lignes douteuses mises de côté, propositions à valider dans `/admin/rapprochements`.
3. **Identifiants Xiaomi.** Ils viennent des saisies du point 3 ci-dessus, ou des identifiants du flux validés un par un dans `/admin/rapprochements`. Rien n'est rattaché sur le seul nom.
4. **Caractéristiques.**
   - Chaque saisie vérifiée (fichier `official-releves.json`) remplace la valeur archivée de la même fiche.
   - Les caractéristiques Open Icecat s'ajoutent dès que l'EAN est connu.
   - Une fois toutes les fiches confirmées, l'archive pourra être retirée (sur ta décision).
5. **Autres constructeurs.** Apple, Samsung et le Google Store acceptent aujourd'hui notre robot. S'ils le refusent un jour, le même mécanisme s'appliquera : ajout du domaine à `REFUSED_HOSTS` (`src/lib/user-agent.ts`), arrêt des requêtes, saisie manuelle ou flux autorisé.
