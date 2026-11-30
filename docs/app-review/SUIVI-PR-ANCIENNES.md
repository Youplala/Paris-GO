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

Sur la pile `bfeb362` utilisée ici, TypeScript, les 241 tests Node, les 111 tests Jest et l’export
iOS JavaScript passent après correction des liens. En revanche, `npm run lint` échoue localement :
514 erreurs et 6 avertissements, dans les globales Jest, des scripts/tests et l’éditeur
`store-screenshots/`. Le lint ciblé des sources mobiles modifiées et du nouveau test passe ;
les 13 erreurs de globales de `__tests__/about.test.js` sont identiques sur son contenu de base
`bfeb362`. Les autres fichiers signalés ne sont pas modifiés par ce correctif. Ne pas présenter
ce résultat local comme un gate lint vert malgré le run GitHub vert cité plus haut.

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
  de lecture ni doublon Photos ; la copie ré-encodée sans métadonnées et la date/GPS stockés
  séparément dans la fiche locale ;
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
