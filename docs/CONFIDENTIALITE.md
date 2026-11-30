# Politique de confidentialité de Paris GO

Dernière mise à jour : 30 novembre 2026

Paris GO est une application mobile gratuite et open source éditée par Élie Brosset. Elle aide à
retrouver et à rephotographier des points de vue historiques de Paris. Paris GO n’exige aucun
compte et n’intègre ni publicité ni outil d’analyse d’audience propre à l’éditeur. Le fournisseur
de carte Android collecte toutefois les données techniques décrites ci-dessous pour fournir et
améliorer son service.

## Données traitées sur l’appareil

Avec votre autorisation, l’application utilise :

- votre position, pour afficher les points de vue proches et vous guider. Si vous avez déjà
  accordé cette autorisation, une position peut aussi être conservée avec votre prise de vue
  pour préparer le point du dépôt. Elle reste séparée du fichier image, dans la fiche locale de
  la photo. La précision disponible dépend de votre autorisation et de la mesure ; le centre
  d’un secteur historique ne constitue pas une position précise de prise de vue ;
- la caméra, pour prendre une photographie ;
- la photothèque en ajout uniquement, pour copier les photographies que vous créez. Une nouvelle
  prise est d’abord enregistrée automatiquement dans l’espace privé de l’application, visible
  dans « Mes photos ». Après l’animation de la revue, l’application tente une copie dans Photos
  et peut alors demander l’autorisation d’ajout, sans bouton d’enregistrement supplémentaire.
  Un refus n’empêche pas la conservation dans Mes photos ;
- une photo que vous choisissez vous-même dans le sélecteur du système (photothèque ou fichiers),
  si vous préférez importer une photo déjà prise. Paris GO ne reçoit que cette photo, sans accès
  au reste de votre photothèque. Il en lit seulement la date et, si elle en a un, le lieu de prise
  de vue (GPS), pour préremplir la date et le point du formulaire de dépôt. Ces informations
  restent locales tant que vous n’ouvrez pas le formulaire. Dès son ouverture, la position
  disponible est fournie au formulaire officiel et à son géocodeur pour préparer l’adresse,
  avant l’envoi final du dépôt. Un avis près de l’action de contribution vous l’indique. Le GPS et
  la date sont conservés séparément dans la fiche locale ; la copie image gardée est ré-encodée
  en JPEG puis débarrassée des données EXIF, XMP, IPTC et des commentaires. Les profils de couleur ICC
  utiles à son affichage sont conservés. Si le système masque la position, Paris GO ne tente pas
  de la retrouver dans la photothèque. L’import ne demande pas d’autorisation de lecture générale de Photos et ne
  crée pas de doublon dans Photos.

Vos photos, leurs statuts de dépôt, vos balades et vos réglages sont conservés localement sur
votre appareil. Si vous choisissez de mémoriser vos informations de
contributeur (prénom et nom, e-mail, et facultativement âge, commune de résidence et pays), elles
sont aussi conservées uniquement sur votre appareil, et vous pouvez les oublier à tout moment
depuis l’écran de dépôt. Paris GO ne les transmet pas à son éditeur et ne possède
aucun serveur de comptes ou de stockage utilisateur.

Vous pouvez retirer les autorisations dans les réglages iOS ou Android. Désinstaller l’application
supprime ses données locales. Les photos déjà enregistrées dans votre photothèque restent sous
votre contrôle et peuvent être supprimées depuis l’application Photos ou Galerie.

Si vous déclenchez un partage, Paris GO prépare une carte avant/après avec crédits, un texte et
le lien du projet pour l’application de destination que vous choisissez. Vous pouvez aussi
exporter vos albums. Ces actions restent volontaires ; les éléments partagés sont ensuite
traités par le service choisi selon ses propres conditions.

## Connexions nécessaires au fonctionnement

L’application peut contacter :

- **GitHub**, pour actualiser son instantané de données publiques ;
- la **Bibliothèque historique de la Ville de Paris**
  (`bibliotheques-specialisees.paris.fr`), pour afficher les images d’archives ;
- **`i0.wp.com`**, un service de distribution d’images opéré par Automattic, par lequel transitent
  les photographies publiées par l’Observatoire ;
- **`tile.openstreetmap.org`**, pour les tuiles de la carte ;
- **`observatoire-photo.paris`**, pour le formulaire intégré lorsque vous ouvrez l’écran de dépôt.
  Il reçoit alors les champs préparés, notamment la date et la position disponible. Les liens
  vers les pages officielles peuvent aussi s’ouvrir dans votre navigateur ;
- le **géocodeur du formulaire officiel**, pour convertir le point en adresse dès l’ouverture
  du formulaire ou lorsque vous déplacez son repère : le client public utilise Nominatim
  (OpenStreetMap) et peut interroger **`geo.api.gouv.fr/communes`** pour compléter le code postal.
  Ces services reçoivent les coordonnées utilisées et les informations techniques de requête.
  Ce fonctionnement est constaté dans le code public du formulaire, sans géocodage de données
  personnelles exécuté pour cette vérification ; les fournisseurs du site peuvent évoluer.

Ces services peuvent recevoir les informations techniques ordinaires d’une requête réseau,
notamment l’adresse IP, selon leurs propres politiques de confidentialité.

Sur Android, la carte repose sur Google Maps SDK. Google indique que ce SDK collecte des
métadonnées de requête et d’appareil, l’adresse IP, les événements d’interaction avec la carte
selon sa configuration et son usage,
des diagnostics de plantage et un identifiant pseudonyme propre au SDK. Google utilise ces données
pour fournir, mesurer et améliorer ses services, et non pour l’attribution publicitaire. Paris GO
ne reçoit pas ces journaux et ne les utilise pas pour suivre ses utilisateurs. Consultez la
[politique de confidentialité de Google](https://policies.google.com/privacy).
Le détail technique est décrit dans les
[déclarations de données du SDK](https://developers.google.com/maps/documentation/android-sdk/play-data-disclosure).

## Dépôt volontaire sur l’Observatoire

L’écran « Dépôt officiel » affiche dans une vue web le formulaire du site
[observatoire-photo.paris](https://observatoire-photo.paris/), animé par le CAUE de Paris.
Paris GO peut y préparer la date, le lieu, les coordonnées du point de vue, le modèle d’appareil et
les deux pièces jointes attendues : la photographie d’archive puis la photographie actuelle.
La position disponible est communiquée au formulaire et à son géocodeur dès l’ouverture pour
préparer l’adresse ; ouvrir ce formulaire n’enregistre pas une contribution. Le dépôt et le
téléversement des photos par le formulaire demandent toujours votre validation finale.
Le commentaire reste libre pendant la saisie ; lors de l’envoi que vous déclenchez, la mention
« Photo refaite avec Paris GO. » y est ajoutée si Paris GO n’y est pas déjà mentionné. Un avis
près du champ vous l’indique. Vous pouvez modifier ou remplacer les éléments préparés. Votre
identité n’est préremplie que si vous avez choisi de la mémoriser sur votre appareil ; sinon vous
la renseignez vous-même. Vous cochez vous-même les consentements, vérifiez le formulaire puis
déclenchez l’envoi. Aucun dépôt n’est automatique.

Lorsque vous validez ce formulaire, les informations et photos choisies sont transmises directement
au site de l’Observatoire pour enregistrer le dépôt, et non à l’éditeur de Paris GO. Cette étape
est distincte de la préparation du point et du géocodage déjà effectués à l’ouverture. Leur traitement, leur modération, leur
publication et leur durée de conservation relèvent de l’Observatoire et de ses propres conditions.
Une confirmation de réception ne vaut pas publication : la modération peut prendre plusieurs
jours. Paris GO recherche ensuite l’identifiant du dépôt dans l’instantané public actualisé et
signale sa publication dans l’application, sans notification push ni recherche par identité
ou GPS. Sans confirmation, le dépôt est « à vérifier » : il n’est pas renvoyé automatiquement.

## Données publiques affichées

Paris GO affiche des données et photographies déjà publiques de l’Observatoire et de la
Bibliothèque historique de la Ville de Paris. Les noms des photographes et contributrices ou
contributeurs sont affichés uniquement pour l’attribution des œuvres et des contributions.

## Contact

Pour toute question relative à cette politique ou pour signaler un problème, ouvrez une demande
sur le [dépôt public de Paris GO](https://github.com/Youplala/reprise/issues). Cette politique sera
mise à jour si les pratiques de l’application évoluent.
