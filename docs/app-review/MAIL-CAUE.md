# Mail au CAUE de Paris (Observatoire photo participatif)

**Brouillon ; statut d’envoi à confirmer.** Adapter au candidat et aux échanges réellement intervenus avant tout
envoi humain. Ce texte ne prouve aucune demande antérieure ni confirmation de droits.

À : observatoire-photo@caue75.fr
Cc : contact@caue75.fr
Objet : Paris GO, application mobile d'accompagnement de l'Observatoire — demande de confirmation écrite

Bonjour,

Je m'appelle Élie Brosset. Je développe bénévolement Paris GO, une application iPhone gratuite,
sans publicité et open source (licence MIT) qui accompagne la campagne 2026 de l'Observatoire photo
participatif des paysages parisiens. Elle aide les participantes et participants à retrouver les
points de vue du concours « C'était Paris en 1970 », à retrouver le cadrage grâce à une
superposition de l'archive sur la caméra, puis à déposer leur photo sur votre formulaire officiel.

Je prépare le prochain candidat de Paris GO et son dossier App Review pour publication sur
l’App Store. Je vous écris pour vous informer précisément de
ce que fait l'application et vous demander une confirmation écrite (une simple réponse à ce mail
suffit) que ces usages vous conviennent.

Ce que Paris GO utilise :

1. Les données publiques de l'Observatoire (stations, reprises publiées, prénoms et noms des
   contributeurs pour l'attribution), telles qu'elles sont diffusées sur le site et son API publique.
   J'ai bien noté que le règlement (articles 10.1 et 10.2) n'accorde d'autorisation qu'au CAUE et à la
   Ville de Paris : Paris GO ne revendique aucun droit propre et ne fait que montrer, avec un lien
   vers la source, ce que le site publie déjà.
   Un script relève ces données une fois par nuit et publie un instantané normalisé ; l'application
   n'interroge jamais votre API à l'exécution. Les champs sont filtrés par liste blanche et aucune
   adresse e-mail n'est conservée. L'attribution est affichée conformément à l'article 10.3 du
   règlement de participation.
2. L'export GeoJSON de la grille du concours de 1970 publié par le CAUE.
3. Le formulaire officiel https://observatoire-photo.paris/elements/add, affiché dans une vue web
   intégrée. Paris GO préremplit uniquement des champs publics vides (date, lieu, coordonnées, modèle
   d'appareil) et prépare les deux images attendues par votre mode d'emploi : la photographie
   actuelle de l'utilisateur et une copie de la photographie d'archive de la BHVP correspondante.
   Un avis préalable indique que la position disponible est fournie au formulaire et à son
   géocodeur dès l’ouverture volontaire pour préparer l’adresse. Le client public utilise
   Nominatim et peut compléter le code postal via geo.api.gouv.fr/communes ; ce constat repose
   sur la lecture de son code public, sans envoi de GPS personnel pour cette vérification.
   L’identité n’est préremplie que si l’utilisateur a choisi de la mémoriser localement ; il peut
   l’oublier. Un avis annonce que la mention « Photo refaite avec Paris GO. » sera ajoutée au
   commentaire lors de son envoi. L’app ne coche aucun consentement et ne déclenche jamais
   l’envoi : le dépôt reste un acte conscient de
   l'utilisateur, sur votre site, selon vos conditions.
4. Le nom « Observatoire photo participatif des paysages parisiens » et la mention « animé par le
   CAUE de Paris », à titre descriptif. L'application se présente explicitement comme un projet
   indépendant, ni édité ni approuvé officiellement par le CAUE.
5. Le partage volontaire de cartes avant/après et l’export d’albums, avec crédit des images et
   lien du projet. Ces fonctions peuvent reproduire une archive et une reprise déjà publique ;
   je souhaite aussi documenter les conditions applicables à ces usages.

Paris GO ne possède aucun serveur : elle ne reçoit ni les identités ni les photos des utilisateurs,
qui partent directement de votre formulaire. Un bouton « Signaler cette photo » prépare un mail à
cette adresse pour toute reprise publiée posant problème ; dites-moi si vous préférez une autre
adresse.

Pourriez-vous me confirmer par retour que :

- vous autorisez explicitement Paris GO à afficher les données publiques de l'Observatoire (stations,
  reprises publiées, noms des contributeurs), avec attribution et lien vers la source ;
- vous autorisez l'intégration du formulaire officiel avec préremplissage des seuls champs publics,
  l’identité facultativement mémorisée et la mention au commentaire décrites ci-dessus, y compris
  la préparation de la copie de la photographie d'archive que votre formulaire demande ;
- vous précisez les conditions de partage/export des images publiques avec attribution, et les
  éventuels accords de leurs auteurs à recueillir ;
- la formulation des crédits vous convient, ou m'indiquer celle que vous souhaitez.

Je me tiens à votre disposition pour tout ajustement, et je serais heureux de vous présenter
l'application. Le code, la politique de confidentialité et la page des sources sont publics :

- https://github.com/Youplala/reprise
- https://youplala.github.io/Paris-GO/sources/
- https://youplala.github.io/Paris-GO/confidentialite/

Merci beaucoup pour cette campagne, et pour votre temps.

Bien cordialement,
Élie Brosset
eliebrosset@gmail.com
