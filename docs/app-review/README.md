# Dossier App Review — prochain candidat Paris GO

Préparation actualisée le 30 novembre 2026, en réponse au dossier historique « Guideline 2.1
Information Needed ». Les anciennes références de builds et de vidéo ne prouvent pas l’état du
prochain candidat. Ne coller aucun texte à trous dans App Store Connect.

Dernier état EAS fourni : **1.0.0 (17)** terminé le **27 novembre 2026**, commit **286795b**.
Cette information n’établit ni la distribution TestFlight ni l’accès du groupe externe `caue`,
et ne couvre pas les changements intervenus depuis ce commit.

## Avant la recette

- [ ] Identifier le candidat réel : version `[VERSION]`, build `[BUILD]`, commit `[SHA]`,
  profil `[PROFIL]`, date `[DATE]`. Un nouveau build exige une autorisation de diffusion dédiée.
- [ ] Faire les contrôles automatisés et natifs de [PUBLICATION.md](../PUBLICATION.md), en
  distinguant simulateur et appareils physiques. Relever les versions des bibliothèques natives
  et les permissions effectivement présentes ; ne pas les déduire d’un export JavaScript.
- [ ] Dans App Store Connect, vérifier traitement du build, conformité, éventuelle Beta App Review,
  affectation à `caue`, lien public actif et installation TestFlight réellement possible.
- [ ] Vérifier Mes photos, l’enregistrement automatique, le sélecteur privé Photos/Fichiers,
  la date/GPS de l’import séparés du fichier ré-encodé, la copie Photos en ajout uniquement,
  le partage et le formulaire sans dépôt réel. Relever modèle, OS, build et résultat.

Le [gate #29](https://github.com/Youplala/Paris-GO/issues/29) permet le TestFlight de recette
avant PostHog ; il bloque encore l’App Store public tant que le raccordement privé demandé
n’est pas vérifié. Aucun SDK analytique n’est ajouté par ce dossier.

## Avant la réponse à Apple et la publication

1. Documenter les droits réellement obtenus, leurs dates et les usages couverts. Les fichiers
   [MAIL-CAUE.md](MAIL-CAUE.md) et [MAIL-BHVP.md](MAIL-BHVP.md) sont des **brouillons**,
   à adapter au contexte ; leur envoi et les réponses sont à confirmer. Ils ne constituent pas
   des autorisations.
2. Vérifier le contenu effectivement déployé du site et ses liens sous
   `https://youplala.github.io/Paris-GO/` (confidentialité, support, conditions, sources), puis
   les URL saisies dans App Store Connect. Un HTTP 200 seul ne prouve pas la mise à jour du contenu.
3. Filmer le **candidat retenu** sur iPhone physique selon
   [SCRIPT-ENREGISTREMENT.md](SCRIPT-ENREGISTREMENT.md), avec modèle/iOS/build réellement observés.
4. Compléter [REPONSE-APP-STORE-CONNECT.md](REPONSE-APP-STORE-CONNECT.md) et joindre la vidéo
   réelle. Vérifier les sept réponses et les déclarations de confidentialité sur le binaire final,
   en tenant compte de tout raccordement analytique intervenu depuis cette préparation.

Les validations du prochain candidat, la vidéo, les vérifications de console et les confirmations
de droits restent **en attente** dans ce dossier. Aucune soumission, aucun mail ni aucune
distribution n’est déclenché par ces instructions de préparation.

Le [tri des anciennes PR et issues](SUIVI-PR-ANCIENNES.md) distingue les travaux remplacés,
les contrôles manquants et les corrections à rapprocher avec le site public.
