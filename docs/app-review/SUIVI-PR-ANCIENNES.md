# Tri des anciennes PR et suivi publication — 30 novembre 2026

Lecture seule des PR/issues ; aucune fermeture ni modification de statut effectuée.
Le projet réel est [Roadmap](https://github.com/users/Youplala/projects/2), projet utilisateur
privé n° 2. Son champ Status propose **Todo**, **In Progress**, **Review**, **Done**.
Les items #7 et #45 sont encore **Todo** au moment de la lecture ; #29, #55 et #56 n’ont pas
été trouvés parmi les 141 items lus. Ne pas en déduire qu’ils sont clos.

## PR #55 : solder la proposition globale, isoler les améliorations encore souhaitées

[PR #55](https://github.com/Youplala/Paris-GO/pull/55) est ouverte et non fusionnable.
Ne pas tenter de fusionner son ancienne branche en bloc.

| Proposition de #55 | État sur la pile actuelle | Recommandation |
| --- | --- | --- |
| Onglet Mes photos, feuille À propos, rappel/pastille, ancienne route du carnet | Repris par [#69](https://github.com/Youplala/Paris-GO/pull/69), avec filtres et comptage affinés | Considérer cette partie remplacée |
| Photo gardée dès la revue, copie Photos après animation, Plus tard | Repris par #69 ; l’import de la pile actuelle évite une nouvelle copie Photos | Considérer remplacé ; conserver la recette physique en attente |
| Statut envoyé/reçu, retour vers les photos | Dépassé par [#68](https://github.com/Youplala/Paris-GO/pull/68) : reçu vérifié, dépôt incertain, identifiant public et suivi de publication | Préserver les états actuels, ne pas réintroduire un simple booléen « envoyé » |
| Partage et cohérence des photos | [#70](https://github.com/Youplala/Paris-GO/pull/70) ajoute carte avant/après + texte + lien ; les liens sont corrigés par le présent travail | Préserver le flux actuel |
| Guide et identité proposés une seule fois | Le guide reste utilisé via `official-contribution-guide-storage.ts`, et l’identité est mémorisée sur choix explicite | Ne pas supprimer ce stockage en suivant le point ouvert obsolète de #55 ; éventuel ajustement UX séparé |
| Viseur, boutons ghost/tailles/haptique, indications « Y aller »/zone/indices, harmonisation carte | Plusieurs composants ont évolué depuis ; l’API actuelle de PrimaryButton ne propose pas ghost/tailles, et les ajouts field-spot de #55 ne sont pas présents | Si encore désirés, ouvrir des tâches UX ciblées avec critères et recette, sans bloquer la correction des liens |
| Date de campagne supposée dans #55 | Cette hypothèse ne constitue pas une source pour la date affichée | Vérifier une confirmation officielle avant tout ajout ciblé ; pas de nouvelle date codée ici |

Après accord du responsable produit, #55 peut être soldée comme proposition remplacée, en
reportant uniquement les améliorations explicitement retenues. Cela ne certifie pas toute sa
recette native et ne clôt aucune issue de dépôt par association.

## PR #56 : remplacer par les correctifs actuels, conserver les gates externes

[PR #56](https://github.com/Youplala/Paris-GO/pull/56) est ouverte et non fusionnable.
Ses corrections de liens et de documentation sont reprises sur le code actuel par ce travail ;
le site reste un chantier séparé. Sa bascule du formulaire vers `opppp.cartes.xyz` ne doit pas être
reprise automatiquement : les deux formulaires répondent HTTP 200 au contrôle du jour et le code
actuel sécurise `observatoire-photo.paris`. Toute migration exige son propre contrat et ses tests
de navigation, bridge, pièces jointes et reçu.

La date de campagne citée par #56 doit être rattachée à la confirmation originale si une date est
ajoutée à l’interface ; pas de cherry-pick global. Les changements de `store.config.json` et du
README de cette PR ne sont pas appliqués par ce périmètre : vérifier les URL réellement saisies
dans les consoles plutôt que considérer ce fichier comme preuve d’une mise à jour externe.

Recommandation : solder #56 comme remplacée une fois les correctifs actuels relus et ceux du site
rapprochés ; garder #45 ouverte jusqu’aux preuves de déploiement et de console. Aucun droit,
accès TestFlight, build distribué ou envoi de mail n’est établi par le corps de cette ancienne PR.

## Issue #7 : socle largement réalisé, ne pas affirmer le critère RED

[Issue #7](https://github.com/Youplala/Paris-GO/issues/7) a été rouverte pour un ancien fixture
`OfficialPrefill.note` incompatible. Ce champ n’est plus dans le test actuel. `quality.yml`
s’exécute sur PR vers main, avec permissions en lecture seule et étapes distinctes : installation
verrouillée, TypeScript, lint, tests, export iOS JavaScript. Les services fieldbook, dépôt et
snapshot ont maintenant des tests ; les commandes locales sont documentées.

Le [run qualité de #70](https://github.com/Youplala/Paris-GO/actions/runs/46446353791), sur son
commit avant intégration à main, est vert sur toutes ces étapes. Cela ne prouve pas le critère
« une régression volontaire fait échouer la CI » : aucun run CI RED intentionnel n’a été vérifié.
Le travail présent ajoute ses propres tests de liens avec échec local avant correction ; cela
n’est pas un test RED du workflow GitHub.

Recommandation : rapprocher les critères déjà couverts, documenter le contrôle RED CI manquant et
investiguer tout échec local actuel avant de décider de la fermeture. Ne pas fermer #7 par simple
association à la correction de publication.

### Diagnostic corrigé et contrôle global vérifié

L’attribution initiale des **514 erreurs / 6 avertissements** à `npm run lint` était imprécise :
**RTK 1.2.1 réécrit cette commande en `rtk lint`**, qui exécute ESLint sur la racine. Sans cette
réécriture, le script initial `expo lint` passe aussi localement, mais ne couvre par défaut que
`src/`, `app/` et `components/`. Le run CI cité plus haut utilise bien `npm run lint` → `expo lint`,
sans RTK. Il était donc vert sur une portée plus étroite ; ce n’est pas une preuve de contrôle
global vert. La commande `rtk rewrite 'npm run lint'` permet de constater la réécriture.

La version Node est la même qu’en CI : **22.23.5**. Les versions verrouillées sur le main de #70
et sur cette pile sont identiques pour Expo **58.0.26**, ESLint **9.39.5** et eslint-config-expo
**58.0.4**. Aucune dépendance ni aucun lockfile n’a été modifié par la correction du lint.

Le diagnostic global initial se répartissait ainsi : **87 erreurs / 3 avertissements** dans
l’éditeur autonome `store-screenshots/`, et **427 erreurs / 3 avertissements** dans le projet
racine. Parmi ces derniers, 425 étaient des `no-undef` sur les globales Jest ou Node ; les cinq
autres diagnostics concernaient des tests : effet pendant le rendu du harness de hook,
mock WebView sans nom, `require` dans la factory du mock AsyncStorage, import mal placé et import
inutilisé. Aucun diagnostic applicatif de `src/` n’a été masqué ou exclu.

Le script devient **`expo lint .`** : CI et contrôle local portent explicitement sur la racine,
tests, scripts et configuration inclus. Les exclusions concernent uniquement les sorties
générées `.expo/`, `dist/`, `web-build/`, `ios/`, `android/`, et l’éditeur autonome
`store-screenshots/`. Les globales Jest et Node sont déclarées par groupe de fichiers ;
`__dirname`/`__filename` ne sont pas ajoutés aux modules `.mjs`. Les cinq diagnostics de tests
sont corrigés et les anciennes annotations de globales devenues redondantes sont retirées.
Aucune règle applicative n’est désactivée.

Preuves après correction, sous Node 22 :

- `npm run lint` → `expo lint .` : **exit 0**.
- `node node_modules/eslint/bin/eslint.js . --format json` : **245 fichiers**, dont **159 sources
  mobiles**, **0 erreur / 0 avertissement**, aucun fichier de l’éditeur autonome.
- `npx tsc --noEmit` : **exit 0**.
- `npm test -- --runInBand` : **244 tests Node + 111 tests Jest**, tous réussis.
- Les trois tests de configuration ESLint reconnaissent les bons contextes, refusent les
  globales Jest/Buffer dans l’app et `__dirname` en ESM, vérifient les exclusions et maintiennent
  une erreur sur un appel conditionnel de hook. Avant correction : **2 échouent / 1 passe** ;
  après : **3 passent**. Ce RED local ne remplace pas le critère RED du workflow GitHub.
- `git diff --check` : **exit 0**. L’export iOS JavaScript de la première phase était vert ;
  aucun changement applicatif ni dépendance native n’est ajouté par cette correction du lint.

La PR #73 reste empilée sur `feat/import-gps` : le workflow qualité ne cible que les PR vers
`main` et doit donc encore être exécuté sur la pile rapprochée avant fusion. La recette native
du futur candidat reste en attente.

## Issue #45 : ne pas clore avant les preuves externes

[Issue #45](https://github.com/Youplala/Paris-GO/issues/45) reste ouverte. Les documents du dépôt
sont actualisés ici, mais il reste à déployer la politique du site, relire son contenu via HTTP,
vérifier les liens configurés dans App Store Connect et confronter les déclarations au binaire
final. Le retrait de l’indicateur ne prouve pas la disparition d’une clé native de permission.
La validation du prochain candidat et sa vidéo restent à fournir.

## Issue #29 : recette autorisée avant analytics, App Store encore bloqué

[Issue #29](https://github.com/Youplala/Paris-GO/issues/29) reste ouverte : elle autorise
explicitement le TestFlight de recette avant PostHog. Elle bloque la publication App Store tant
que les événements privés ne sont pas visibles dans le projet dédié. Aucun SDK n’est ajouté
ici ; le raccordement et ses impacts sur confidentialité, site et stores relèvent d’un travail
séparé. Les vérifications du groupe `caue`, les droits et la vidéo suivent
[PUBLICATION.md](../PUBLICATION.md).

## Rapprochement avec les travaux GPS et site

Aucune source d’import/GPS/dépôt ni aucun fichier `site/` n’est modifié ici. La politique du dépôt
est le texte à rapprocher avec `site/confidentialite/index.html` ; le worker du site doit propager :

- la date de mise à jour et le retrait de la fonction de cadrage retirée ;
- Mes photos conservé automatiquement, puis tentative d’ajout Photos après l’animation,
  avec conservation privée en cas de refus ;
- l’import d’une seule photo via le sélecteur privé Photos/Fichiers, sans permission générale
  de lecture ni doublon Photos ; la copie JPEG sans EXIF/XMP/IPTC/commentaires, profils de couleur
  conservés, et la date/GPS stockés séparément dans la fiche locale, sans contourner le masquage OS ;
- le point fourni au formulaire et à son géocodeur dès l’ouverture volontaire pour préparer
  l’adresse, annoncé près du CTA et dans le menu Mes photos ; Nominatim et, éventuellement,
  `geo.api.gouv.fr/communes` observés dans le code public, sans envoi de GPS personnel pour ce constat ;
- l’identité préremplie seulement après mémorisation choisie, et la possibilité d’oubli ;
- le commentaire libre, l’avis et la signature « Photo refaite avec Paris GO. » ajoutée lors de
  l’envoi manuel si Paris GO n’est pas déjà mentionné ;
- le partage/export volontaire, la distinction reçu/publié, la modération de plusieurs jours,
  le suivi par identifiant dans le snapshot et l’absence de renvoi automatique ;
- Google Maps Android et ses données techniques, avec lien vers la documentation du SDK,
  sans confondre ce flux existant avec un SDK d’analyse d’audience propre à Paris GO ;
- les URL publiques sous `/Paris-GO/`, en conservant l’origine actuelle du formulaire tant
  qu’une migration dédiée n’a pas été décidée et validée.

Les modifications GPS ultérieures doivent être rapprochées de `docs/CONFIDENTIALITE.md`,
`docs/PUBLICATION.md` et du parcours vidéo : ne pas présenter le centre d’un secteur comme une
position précise ni déplacer le GPS dans le JPEG. Les liens mobiles modifiés ici sont dans
`src/constants/legal.ts`, `src/screens/about/index.tsx` et l’en-tête de requête de
`src/services/bhvp-images.ts` ; aucun chevauchement attendu avec les sources GPS ou `site/`.
