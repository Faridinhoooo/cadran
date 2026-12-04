# Activation eBay (clés de production)

## Ce que fait PICKJUST avec eBay

| Usage | Données | Affichage |
|---|---|---|
| Offres neuves et reconditionnées | annonces à prix fixe de **vendeurs professionnels** situées en France, rattachées par EAN, référence fabricant ou code réglementaire + capacité confirmée | prix vérifié, comme les boutiques officielles (`scripts/ebay-offers.ts`) |
| Cote d'occasion entre particuliers | prix demandés, annonces non comparables écartées avec motif | cote du marché, jamais « dans ton budget » (`scripts/ebay.ts`) |

Aucun identifiant de compte eBay n'est conservé (ni pseudonyme ni identifiant d'utilisateur).

## Étapes

1. **Mettre en ligne l'adresse de notification** (déploiement de production du code eBay) :
   `https://pickjust.fr/api/ebay/suppression-compte`.
2. **Créer le jeton de vérification** (32 à 80 caractères : lettres, chiffres, `_`, `-`). Par exemple dans PowerShell :
   `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 62 | % {[char]$_})`
3. **Vercel → Settings → Environment Variables** (Production ; Preview si besoin) :

   | Variable | Valeur |
   |---|---|
   | `EBAY_VERIFICATION_TOKEN` | le jeton de l'étape 2 |
   | `EBAY_DELETION_ENDPOINT` | `https://pickjust.fr/api/ebay/suppression-compte` (exactement la même adresse que dans le portail eBay) |
   | `EBAY_CLIENT_ID` | App ID (Client ID) de production |
   | `EBAY_CLIENT_SECRET` | Cert ID (Client Secret) de production |
   | `EBAY_IMPORT_ACTIVE` | **ne pas créer pour l'instant.** `1` lancera l'import des offres et de la cote d'occasion ; absent, l'import reste désactivé même avec les clés (qui servent aussi à vérifier les signatures) |
   | `EBAY_CAMPAIGN_ID` | facultatif : identifiant de campagne eBay Partner Network (liens rémunérés) ; sans lui, liens non rémunérés |
   | `EBAY_MAX_CALLS` | facultatif : plafond d'appels par import (3000 par défaut) |

   Puis redéployer pour que la route lise les variables.
4. **Portail eBay Developers → Alerts & Notifications → Marketplace Account Deletion** :
   - adresse : `https://pickjust.fr/api/ebay/suppression-compte` ;
   - jeton : celui de l'étape 2 ;
   - **Save** : eBay envoie un défi, la route répond automatiquement ;
   - **Send Test Notification** : la route répond 204.
5. **Activer le jeu de clés de production** dans le portail.
6. Même variables dans `site/.env.local` pour les imports locaux.

## Après activation

- Lancer un import local (`npx tsx scripts/import.ts --only=offers`) : le journal donne le nombre d'offres vérifiées
  et chaque motif d'exclusion.
- Les champs de réponse de l'API Browse ont été codés de façon défensive (documentation non consultable sans compte) :
  un champ absent écarte l'annonce, sans jamais la valider. Le premier import réel sert de contrôle ; le motif
  « type de vendeur inconnu » en grand nombre signalerait un champ à adapter.

## Signature des notifications

- Chaque notification porte l'en-tête `X-EBAY-SIGNATURE` (ECDSA, empreinte SHA-1). La route lit la clé publique
  correspondante dans l'API Notification d'eBay (avec les clés de production, cache d'une heure) et vérifie le corps.
- Signature absente, illisible ou fausse : refus (412). Clé impossible à obtenir (clés pas encore actives) :
  notification acquittée sans traitement, car PICKJUST n'agit jamais sur son contenu.

## Limites connues

- Rattachables aujourd'hui : configurations avec EAN ou référence (Samsung), ou code réglementaire connu (OPPO,
  Xiaomi/REDMI/POCO, Google, codes vérifiés), et identifiant européen déclaré à EPREL (85 modèles, dont 13 iPhone :
  16, 16e, 17, 18 Pro). Un iPhone d'une autre région porte un autre numéro A#### : il est écarté. Les iPhone antérieurs
  au 16 (absents d'EPREL) ne sont rattachables que par EAN.
- Frais obligatoires inconnus (`null`) : la fiche les signale « à vérifier », comme pour Samsung.
