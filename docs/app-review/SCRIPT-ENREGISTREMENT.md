# Vidéo App Review — à produire sur le candidat retenu

Le dossier historique demande une vidéo sur appareil physique, depuis le lancement de l’app,
montrant le parcours et ses demandes d’autorisation. Vérifier la demande Apple encore applicable
dans App Store Connect avant de filmer. Durée indicative : 4 à 6 minutes.

## Fiche à renseigner avant de filmer

- Version/build/commit : `[VERSION]` / `[BUILD]` / `[SHA]`.
- Installation : `[TESTFLIGHT OU AUTRE CANAL RÉEL DU CANDIDAT]` ; accès constaté le `[DATE]`.
- iPhone physique : `[MODÈLE]` ; iOS `[VERSION EXACTE]` ; date `[DATE]`.
- Fichier de vidéo : `[NOM ET EMPLACEMENT]` ; pièce jointe Apple : `[À CONFIRMER]`.
- Dernier iOS demandé par Apple : `[À VÉRIFIER]` ; ne pas inventer la version installée.

Préserver les photos réelles avant toute réinstallation : elle supprime les données locales.
Pour filmer les permissions au premier usage, utiliser une installation de test propre et noter
les réglages de départ. Ne montrer aucune donnée personnelle ni photo privée. Préparer une
image de test dont les droits sont maîtrisés pour l’import, avec puis sans GPS si utile.

Vérifier internet et l’accès à `https://observatoire-photo.paris/elements/add` ; un HTTP 200 ne
garantit pas le fonctionnement complet. En cas d’erreur, la filmer et la décrire honnêtement.
Le contrôle du 30 novembre 2026 n’est pas une garantie pour le jour de l’enregistrement.

## Parcours

1. Depuis l’accueil iOS, lancer Paris GO. Montrer l’onboarding du candidat et l’exploration sans
   position, puis l’action de localisation et la demande réellement affichée. Relever le choix.
2. Accueil : ouvrir un lieu, montrer archive, auteur et crédits BHVP, puis le comparateur s’il
   existe. Carte : grille, marqueurs, ouverture d’un lieu. Sans réseau, les données embarquées
   restent utilisables, mais les images distantes et fonds de carte ne sont pas garantis.
3. Communauté : comparaisons publiées et attribution. « Signaler cette photo » prépare un mail
   ou propose les éléments à copier ; annuler sans rien envoyer et sans exposer d’adresse privée.
4. Viseur : « Refaire cette photo », demande caméra réellement observée, superposition et
   réglage de transparence, objectifs disponibles, puis prise de vue. Ne pas simuler de demande
   de permission absente ni attribuer au candidat une fonction retirée.
5. Revue : montrer la photo gardée **automatiquement** dans Mes photos. Après l’animation,
   montrer la demande Photos en **ajout uniquement** si elle apparaît et son résultat.
   Un refus doit laisser la copie privée disponible. « Plus tard » permet de la retrouver dans
   l’onglet Mes photos après fermeture et relancement. Aucun bouton « Enregistrer » n’est requis.
6. Import : choisir une seule image via Photos (sélecteur système privé) ou Fichiers. Montrer
   la revue et la conservation dans Mes photos, sans demande de lecture générale de Photos ni
   nouvelle copie dans la photothèque. Relever la date et, si disponible, le point GPS conservé
   séparément du fichier ré-encodé. Vérifier le repli sans GPS sans inventer une position précise.
7. Partage : ouvrir la feuille de partage d’une comparaison ; vérifier carte, crédits, texte et
   lien `https://youplala.github.io/Paris-GO/`, puis annuler sans message envoyé.
8. Avant d’ouvrir « Contribuer à l’Observatoire », montrer l’avis : la position disponible est
   communiquée au formulaire et à son géocodeur dès l’ouverture pour préparer l’adresse.
   Utiliser une donnée synthétique pour la recette ; sans GPS à communiquer, ne pas inventer
   de point. Le client public utilise Nominatim et peut compléter le code postal via
   `geo.api.gouv.fr/communes`, constat par lecture du bundle et non par envoi de GPS personnel.
   Montrer ensuite le formulaire officiel, les informations préparées
   et les deux fichiers (archive puis photo actuelle). Montrer que l’identité ne revient que sur
   choix de mémorisation, puis l’option d’oubli avec une identité de test non envoyée. Montrer
   l’avis annonçant la signature « Photo refaite avec Paris GO. » ajoutée au commentaire lors
   de l’envoi. **Ne pas cocher les consentements et ne pas envoyer le vrai formulaire.**
9. Revenir dans Mes photos. Expliquer les statuts à contribuer / à vérifier / en attente de
   publication / publiée sans fabriquer de reçu. La réception ne vaut pas publication ; la
   modération peut prendre plusieurs jours. Si un scénario fixture/à blanc est filmé pour la
   recette, le signaler explicitement : il ne prouve pas un envoi ou une publication réels.
10. Facultatif : montrer les permissions réellement présentes dans Réglages iOS. Relever toute
    différence avec le parcours prévu ; ne pas affirmer l’absence d’une clé native non inspectée.

## Après la capture

Regarder la vidéo entière : lancement et demandes visibles, absence de données personnelles,
aucun envoi réel, build cohérent avec la fiche. Exporter en `.mp4` si nécessaire, par exemple :

```bash
ffmpeg -i Enregistrement.mov -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart -an paris-go-app-review.mp4
```

Compléter la réponse App Review avec **uniquement les faits filmés ou vérifiés**. La personne
autorisée joint ensuite le fichier et saisit les notes dans App Store Connect. Ce script n’atteste
ni l’existence de la vidéo ni son envoi.
