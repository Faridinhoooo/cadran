# PickJust — Contrôle des prix et des photos sur 20 smartphones (3 décembre 2026)

Échantillon : 20 modèles présents dans les recommandations, répartis sur les budgets moins de 200 €, 200–300 €, 300–400 €, 400–600 €, 600–800 € et plus de 800 €. Il compte 15 offres neuves et 3 reconditionnées, chez trois vendeurs : Xiaomi (mi.com), Samsung (samsung.com) et Apple (apple.com).

> **Correctif du 3 décembre 2026, après vérification en production** (voir `docs/VERIFICATION-PRODUCTION.md`) : les photos Wikimedia ne sont pas importées par la construction en ligne. Elles n'existent que dans la base locale. Sur le site public, seuls 4 de ces 20 modèles ont un visuel autorisé (Galaxy A27, S25, S26 FE, S25 Ultra, tous via Icecat), et non 7. Le Galaxy S26, dont l'offre porte un code reconditionné inconnu d'Icecat, n'a pas d'image en ligne.

## 1. Vérifications réellement effectuées chez les vendeurs

Le 3 décembre 2026, au matin, j'ai ouvert chaque page vendeur dans le navigateur. J'ai comparé le libellé de la variante, la capacité, l'état, le prix TTC et les mentions de livraison avec la fiche PickJust en ligne. Les 20 fiches PickJust indiquent « Relevé le 3 décembre 2026 à 01:23 ».

| # | Modèle et variante | Fiche PickJust | Page vendeur | Prix PickJust | Prix vendeur | Frais | Photo (source) | Correction effectuée |
|---|---|---|---|---|---|---|---|---|
| 1 | REDMI 15 5G · Noir 4 + 128 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-15-5g?go=128) | [mi.com](https://www.mi.com/fr/product/redmi-15-5g/buy/?gid=4223712938) | 189 € | 189 € | hors livraison | illustration indicative (aucune image autorisée) | variante affichée |
| 2 | REDMI 15C 5G · Vert 4 + 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-15c-5g?go=256) | [mi.com](https://www.mi.com/fr/product/redmi-15c-5g/buy/?gid=4223711741) | 199 € | 199 € | hors livraison | illustration | variante affichée |
| 3 | REDMI 17C 5G · Noir 4 + 128 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-17c-5g?go=128) | [mi.com](https://www.mi.com/fr/product/redmi-17c-5g/buy/?gid=4223718006) | 203 € | 203 € | hors livraison | illustration | variante affichée |
| 4 | REDMI 17 5G · Noir 4 + 128 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-17-5g?go=128) | [mi.com](https://www.mi.com/fr/product/redmi-17-5g/buy/?gid=4223718000) | 229 € | 229 € | hors livraison | illustration | variante affichée |
| 5 | REDMI 13C 5G · Noir 4 + 128 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-13c-5g?go=128) | [mi.com](https://www.mi.com/fr/product/redmi-13c-5g/buy/?gid=4223704501) | 219 € | 219 € | hors livraison | illustration | variante affichée |
| 6 | Galaxy A27 5G · 128 Go · SM-A276BLIBEUB · neuf | [fiche](https://pickjust.vercel.app/telephone/samsung-galaxy-a27-5g?go=128) | [samsung.com](https://www.samsung.com/fr/smartphones/galaxy-a/galaxy-a27-5g-light-pink-128gb-sm-a276blibeub/) | 379 € | 379 € | hors livraison | **Icecat** (code fabricant exact) + Wikimedia | code fabricant affiché |
| 7 | REDMI Note 17 5G · Noir 6 + 128 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-note-17-5g?go=128) | [mi.com](https://www.mi.com/fr/product/redmi-note-17-5g/buy/?gid=4223718105) | 299 € | 299 € | hors livraison | illustration | variante affichée |
| 8 | POCO X8 · Noir **8** + 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/poco-x8?go=256) | [mi.com](https://www.mi.com/fr/product/poco-x8/buy/?gid=4223718623) | 299 € | 299 € | hors livraison | illustration | **écart corrigé** : la fiche annonçait 12 Go de RAM pour un prix relevé sur la version 8 Go |
| 9 | POCO X8 Pro · Vert **8** + 512 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/poco-x8-pro?go=512) | [mi.com](https://www.mi.com/fr/product/poco-x8-pro/buy/?gid=4223715419) | 429 € | 429 € (coupon de 20 € réservé aux nouveaux clients, non appliqué) | hors livraison | illustration | **écart corrigé** : même problème de RAM (12 Go annoncés, 8 Go vendus) |
| 10 | REDMI Note 17 Pro 5G · Bleu 8 + 512 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-note-17-pro-5g?go=512) | [mi.com](https://www.mi.com/fr/product/redmi-note-17-pro-5g/buy/?gid=4223718103) | 399 € | 399 € | hors livraison | illustration | variante affichée |
| 11 | REDMI Note 17 Pro Max 5G · Vert 8 + 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/redmi-note-17-pro-max-5g?go=256) | [mi.com](https://www.mi.com/fr/product/redmi-note-17-pro-max-5g/buy/?gid=4223718088) | 499 € | 499 € | hors livraison | illustration | variante affichée |
| 12 | Galaxy S25 · 128 Go · SM-S931BZDDEUB · neuf | [fiche](https://pickjust.vercel.app/telephone/samsung-galaxy-s25?go=128) | [samsung.com](https://www.samsung.com/fr/smartphones/galaxy-s25/buy/?modelCode=SM-S931BZDDEUB) | 902,05 € | 902,05 € sans reprise (622,05 € « avec la reprise », non retenu) | hors livraison | **Icecat** | photo de toute la gamme S25 retirée ; code affiché |
| 13 | Xiaomi 17T · Violet 12 + 512 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/xiaomi-17t?go=512) | [mi.com](https://www.mi.com/fr/product/xiaomi-17t/buy/?gid=4223716725) | 599,90 € | 599,90 € | hors livraison | Wikimedia, **contrôlée** (Xiaomi_17T.jpg) | photo de toute la gamme 17T retirée |
| 14 | POCO F9 Pro · Noir 12 + 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/poco-f9-pro?go=256) | [mi.com](https://www.mi.com/fr/product/poco-f9-pro/buy/?gid=4223717994) | 689,90 € | 689,90 € | hors livraison | illustration | variante affichée |
| 15 | Galaxy S26 FE · 128 Go · SM-S741BLGDEUB · neuf | [fiche](https://pickjust.vercel.app/telephone/samsung-galaxy-s26-fe?go=128) | [samsung.com](https://www.samsung.com/fr/smartphones/galaxy-s/galaxy-s26-fe-pistachio-128gb-sm-s741blgdeub/) | 799 € | 799 € (« 100 € remboursés » sous conditions, non retenu) | hors livraison | **Icecat** | code affiché |
| 16 | iPhone 17e · 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/apple-iphone-17e?go=256) | [apple.com](https://www.apple.com/fr/shop/buy-iphone/iphone-17e) | 869 € | 869 € | **livraison gratuite affichée** | Wikimedia, **contrôlée** (3 photos Soft Pink) | aucune |
| 17 | Galaxy S25 Ultra · 256 Go · SM5S938BAKDEUH · reconditionné | [fiche](https://pickjust.vercel.app/telephone/samsung-galaxy-s25-ultra?go=256) | [samsung.com](https://www.samsung.com/fr/smartphones/galaxy-s/galaxy-s25-ultra-titanium-jetblack-256gb-certified-re-newed-sm5s938bakdeuh/) | 1 109 € | 1 109 € | hors livraison | **Icecat** + « Visuel du modèle » | code affiché ; mention « Visuel du modèle » |
| 18 | iPhone 16 Plus · 128 Go · Rose · reconditionné | [fiche](https://pickjust.vercel.app/telephone/apple-iphone-16-plus?go=128) | [apple.com](https://www.apple.com/fr/shop/product/fxvw3f/a/iPhone-16-Plus-128-Go-reconditionn%C3%A9-Rose-Sans-abonnement) | 939 € | 939 € | livraison gratuite annoncée sur la page liste Apple reconditionné (pas sur la page produit) | Wikimedia, **non contrôlée** (4 photos de dos) | mention « Visuel du modèle » |
| 19 | iPhone 17 · 256 Go · neuf | [fiche](https://pickjust.vercel.app/telephone/apple-iphone-17?go=256) | [apple.com](https://www.apple.com/fr/shop/buy-iphone/iphone-17) | 1 119 € | 1 119 € | **livraison gratuite affichée** | Wikimedia, 2 photos de dos **non contrôlées** | 2 photos de présentoir (plusieurs téléphones) retirées |
| 20 | Galaxy S26 · 512 Go · SM5S942BZVHRFR · reconditionné | [fiche](https://pickjust.vercel.app/telephone/samsung-galaxy-s26?go=512) | [samsung.com](https://www.samsung.com/fr/smartphones/galaxy-s/galaxy-s26-cobalt-violet-512gb-certified-re-newed-sm5s942bzvhrfr/) | 1 119 € | 1 119 € | hors livraison | **Icecat** + Wikimedia **contrôlée** | photo de toute la gamme S26 retirée ; « Visuel du modèle » |

« hors livraison » : la page produit n'indique aucun frais de livraison. Le total n'est donc pas connu, et PickJust affiche « hors frais · livraison à vérifier » sans compter l'offre comme « dans ton budget ».

Aucune offre de 128 Go n'est affichée pour une capacité de 256 Go. Aucun prix avec reprise, coupon ou remboursement n'est présenté comme accessible à tous.

## 2. Contrôles automatiques (sans ouvrir la page vendeur)

Ces contrôles tournent à chaque relevé quotidien (05:00 UTC) et sont couverts par les tests.

- **Variante exacte** : chaque offre garde la variante relevée chez le vendeur.
  - Xiaomi : coloris, RAM et stockage, par exemple « Vert 8 Go + 512 Go ».
  - Samsung : code fabricant.
  - La fiche l'affiche sous « Variante relevée ».
  - Un test vérifie que le prix de 512 Go reste 429 € et ne reprend jamais celui de 256 Go.
- **Prix sans reprise** : Samsung est lu dans les données structurées de la page, qui donnent le prix sans reprise. Xiaomi est lu dans l'API produit, qui donne le prix public, sans coupon.
- **Fraîcheur** : un prix non revu depuis **3 jours** (contre 7 auparavant) sort des recommandations d'achat. La date du dernier relevé réussi reste affichée.
- **Offre expirée** : une offre absente du dernier relevé passe en « indisponible » sans être supprimée. Elle sort des recommandations.
- **Photos** : une photo marquée « incorrecte » dans `/admin` n'est plus affichée sur le site public. Elle reste en base, ce qui rend le retrait réversible.
- **Reconditionné** : les cartes de recommandation affichent « Visuel du modèle » sous la photo. La fiche précise que les photos montrent le modèle, et non l'exemplaire vendu.

## 3. Trois chiffres

- **Prix concordants : 20 sur 20.** Le prix PickJust est identique au prix du vendeur pour la variante exacte.
- **Totaux livraison comprise confirmés : 3 sur 20.**
  - Sur la page produit : iPhone 17e et iPhone 17.
  - Sur la page liste Apple reconditionné seulement : iPhone 16 Plus.
  - Les 17 offres Xiaomi et Samsung restent « hors livraison ».
- **Modèles avec un visuel autorisé du modèle exact : 7 sur 20.**
  - Icecat, sur code fabricant exact : Galaxy A27, S25, S26 FE, S25 Ultra et S26.
  - Wikimedia, contrôlé : iPhone 17e et Xiaomi 17T.
  - iPhone 16 Plus et iPhone 17 ont des photos libres encore à contrôler dans `/admin`.
  - Les 11 modèles Xiaomi, REDMI et POCO restants gardent l'illustration indicative. Xiaomi ne publie pas d'image réutilisable, et Open Icecat ne connaît ni leur EAN ni leur référence.

## 4. Points de vigilance

- **Galaxy A57 5G** : sa fiche disparaît du site public quand l'offre Samsung est en rupture. Je l'ai remplacé par le REDMI 13C dans l'échantillon. Ce comportement est à revoir à l'étape B.
- **RAM des fiches Xiaomi** : une capacité regroupe parfois plusieurs versions de RAM (8 et 12 Go). La RAM de la variante vendue est désormais enregistrée avec l'offre (`ram_gb`).
- **Livraison Xiaomi et Samsung** : rien sur la page produit. Seul un flux marchand (Awin) ou une lecture du panier, si elle est autorisée, permettrait de connaître le total.

## 5. Import Awin préparé (aucun flux réel disponible aujourd'hui)

`scripts/feeds.ts` est activé par `MERCHANT_FEEDS` dans `.env.local`. Il est testé sur un échantillon au format Awin « Create-a-Feed » ; les valeurs de cet échantillon sont fictives.

- **Rattachement** : uniquement par EAN ou par référence fabricant (MPN), issus d'Open Icecat. Une ligne reconnue seulement par son nom n'est plus importée.
- **Contrôles avant import** :
  - la capacité du libellé doit être celle de l'identifiant ;
  - l'EAN et le MPN doivent désigner la même variante ;
  - l'état (neuf ou reconditionné) doit figurer dans le flux.
- **Lignes ambiguës** : mises de côté, avec leur motif, dans `data/flux-a-verifier/<flux>.csv`. Ce fichier local n'est pas versionné.
- **Réimport sans doublon** : l'identifiant d'offre est stable (source + identifiant produit), et une image est unique par modèle et par URL. Une offre qui disparaît du flux devient indisponible.
- **Images du flux** : enregistrées avec la page marchande comme source et la licence d'affiliation.
  - Elles restent « non vérifiées » tant qu'elles n'ont pas été contrôlées dans `/admin`.
  - Elles n'apparaissent pas sur les cartes, ce qui ne change pas le design.
- **À faire dès qu'un flux réel est disponible** : un premier import en local (`npx tsx scripts/import.ts --only=offers`), puis la relecture du fichier des lignes mises de côté.
