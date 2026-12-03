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

## 5. Dossier de recherche manuelle du 3 décembre 2026 : ce qui a été intégré

### Ce qui a pu être contrôlé

- **EPREL (API officielle).** J'ai lu les fiches de 8 modèles : la référence réglementaire, la marque vérifiée, la disponibilité « ALL » et la date de mise sur le marché de l'UE.
  - **REDMI 17 5G** : sa date passe de « corroborée » à **officielle**, avec le mois de mise sur le marché de l'UE (août 2026, fiche 2751236, déclarée le 06-08-2026). Les sources de presse précédentes sont conservées.
  - **POCO X8** : EPREL déclare une mise sur le marché de l'UE au 01-10-2026, alors que deux sources de presse indiquent une vente en Europe dès septembre 2026. La date corroborée (septembre) est conservée et l'écart est signalé.
  - **REDMI Note 15 Pro et Note 15 Pro+** : EPREL déclare le 13-12-2025 pour l'UE, et la date française officielle déjà enregistrée est janvier 2026. Les deux portées restent distinctes, sans changement.
- **EAN.** Les 31 EAN ont une clé de contrôle EAN-13 valide. Open Icecat en connaît 23, mais leur contenu est réservé à l'offre payante, que je n'ai pas consultée. Aucun EAN n'a donc pu être confirmé par une source contrôlable.
- **Caractéristiques.** Le dossier concorde avec l'archive officielle mi.com pour la batterie, la recharge, l'écran, la fréquence, la photo et l'IP. Aucune valeur n'a été modifiée, car mi.com ne peut plus être contrôlé.
  - **Contradiction à trancher par capture :** recharge du Xiaomi 17T, 50 W dans l'archive contre 67 W dans le dossier.
  - **Valeurs non retenues :** la RAM des variantes 512 Go et 1 To des POCO F9 Ultra et Xiaomi 17T Pro, la RAM du Note 17 Pro, la variante 8/256 Go du Note 14 Pro et du POCO X8, et la variante 8/512 Go du POCO X8 Pro et du Note 15 Pro. Elles restent à confirmer par capture.

### Identifiants : `data/sources/identifiants-candidats.json` et `/admin/rapprochements`

- **15 EAN « à valider »** (variante complète, cohérente avec les capacités relevées) :

| Fiche | EAN et variante |
|---|---|
| REDMI 15C 5G | 6932554458607 (4/128 noir), 6932554458614 (4/256 noir), 6932554459604 (4/256 violet) |
| REDMI 15 5G | 6932554452131 (4/128 noir), 6932554454234 (8/256 gris) |
| REDMI 17 5G | 6939093008690 (4/128 noir) |
| REDMI Note 15 5G | 6932554469658 (6/128 violet) |
| REDMI Note 17 5G | 6939093020425 (6/256 noir) |
| REDMI Note 15 Pro+ 5G | 6932554481605 (8/256 marron) |
| REDMI 13C 5G | 6941812776049 (4/128 noir), 6941812776001 (4/128 argent) |
| Xiaomi 17T | 6932554448417 (12/256 noir), 6932554448967 (12/256 blanc), 6932554447939 (12/512 noir) |
| Xiaomi 17T Pro | 6932554424053 (12/256 noir) |

  Ne valide un EAN que si tu as vu au moins deux sources indépendantes, ou une source constructeur, qui le rattachent à cette variante exacte.
- **16 EAN « incomplets »** : capacité ou RAM absente, variante non relevée, contradiction ou source unique. Le motif est indiqué pour chacun. Ils ne peuvent pas être validés en l'état.
- **3 références fabricant « incomplètes »** : MZB0PFUEU, MZB0MIGEU et RN15PRO5G8256N. La dernière a le format d'un code marchand.
- La file `/admin/rapprochements` est locale. Le fichier versionné garde la même liste, au cas où elle serait perdue.

### Captures qui manquent encore

Ce sont des captures que tu fais toi-même dans ton navigateur ; aucune n'est à demander à un robot.

1. **Date de lancement française** : REDMI 15C 5G (FAQ KA-909795 ou KA-897024 ; je ne garderai que le mois), REDMI 15 5G, REDMI 13C 5G, REDMI Note 14 Pro 5G, POCO F9 Pro et POCO F9 Ultra (page « poco-f9-series-launch »), Xiaomi 17T Pro (page « xiaomi-17t-series-launch »).
2. **Variantes et RAM** (page d'achat ou « caractéristiques ») :
   - POCO F9 Ultra, Xiaomi 17T Pro et REDMI Note 17 Pro ;
   - POCO X8 : 8/256 Go et 12/256 Go ;
   - REDMI Note 14 Pro : variante 8/256 Go.
3. **Recharge du Xiaomi 17T** (page « caractéristiques »).
4. **REDMI 13C 5G** : sa référence 23124RN87G (étiquette énergie) et sa commercialisation française actuelle. Son support de sécurité n'apparaît pas dans la liste Xiaomi Security Center relevée : il reste bloqué tant que 24 mois restants ne sont pas établis.
5. **Engagement de mises à jour du système (« maj_os »)** : il manque pour REDMI 15C, REDMI 15, REDMI 13C, Note 14 Pro, POCO F9 Pro et F9 Ultra. L'engagement de sécurité ne le remplace pas.
