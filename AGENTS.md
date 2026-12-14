# Consignes pour les assistants (Codex, ChatGPT, Claude…)

## Numéro de version — à faire à CHAQUE modification envoyée sur `main`

Le site affiche son numéro de version en bas de page. Il se trouve dans `package.json`, champ `"version"`
(exemple : `"4.13.2"`). **Toute modification envoyée sur `main` doit augmenter ce numéro**, dans le même commit.

Le numéro a trois chiffres : **REFONTE.NOUVEAUTÉ.CORRECTION**.

| Ce que tu as fait | Chiffre à augmenter | Exemple |
|---|---|---|
| **Correction** : une phrase, un bug, un réglage d'affichage, un lot de données ou de fiches, une source ajoutée | le 3e | 4.13.2 → **4.13.3** |
| **Nouveauté** visible par le visiteur : nouvelle page, nouvelle fonction, nouvelle section, nouveau partenaire | le 2e, et le 3e repart à 0 | 4.13.3 → **4.14.0** |
| **Refonte** : changement de nom, d'identité ou de design sur tout le site | le 1er, et les deux autres repartent à 0 | 4.14.0 → **5.0.0** |

- En cas de doute entre correction et nouveauté : c'est une **correction**.
- Une refonte (1er chiffre) seulement si Farid le demande.
- Plusieurs commits pour un même travail : un seul changement de numéro, sur le dernier.
- Les commits automatiques « Historique des prix du … » (pickjust-bot) ne changent pas le numéro.
- Dans le message de commit, indique la nouvelle version au début : `4.13.3 — Corriger …`.
- La CI (`.github/workflows/ci.yml`) échoue si des fichiers du site ont changé sans que le numéro bouge.

Farid tient un historique privé des versions sur son ordinateur (hors de ce dépôt public) :
donne-lui, à la fin de ton travail, le nouveau numéro et une phrase simple qui décrit le changement.
