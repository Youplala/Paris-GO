# Reprise d’un import Fichiers interrompu — 30 novembre 2026

Code livré : `8ed159e006fb686c935e60e0ef3287ac371a4574`, sur la branche `Youplala/parisgo-android-reprise`, depuis `f7ac1d9e5c99d0d14516503fabb4539259b029dc`. Les commits `1335d67` et `75b4e8d` introduisent respectivement la session d’import et la protection du lancement/navigation ; `c27eb84` garde le contexte jusqu’au choix explicite. La recette native finale ci-dessous porte sur `c27eb84d913cc16792877580307a5911a9d1ba74` ; le dernier commit `8ed159e` ajoute seulement le nettoyage d’une mission disparue, avec son assertion d’intégration, et les vérifications automatiques ont été rejouées sur ce dernier code. Ce rapport complète le code sans modifier son comportement.

Le projet Roadmap réel est [Roadmap nº 2](https://github.com/users/Youplala/projects/2), dont les éléments Paris GO ont été consultés. Aucun élément existant ne décrivait précisément cette régression ; le périmètre provient de la recette supervisée. Le sujet voisin [dépôt et carnet nº 67](https://github.com/Youplala/Paris-GO/issues/67) est déjà `Done` ; son statut n’a pas été modifié.

## Cause établie et limite du SDK

La preuve initiale `/tmp/parisgo-candidat-evidence/android-picker-process-death.txt` établit une mort du processus `9383`, suivie du résultat Android `4137` livré au nouveau processus `12515` avant son contexte React. La route exacte affichée vide lors de cette première observation n’a pas été établie ; il ne faut pas la supposer égale à `capture-review`, ni attribuer à la seule SoftException tout le problème d’affichage.

L’inspection primaire porte sur les paquets réellement installés : Expo `58.0.26`, DocumentPicker `58.0.5`, ImagePicker `58.0.10`, Expo Router `58.0.32`, React Native `0.88.1`.

- `expo-document-picker/android/src/main/java/expo/modules/documentpicker/DocumentPickerModule.kt` utilise `startActivityForResult` avec le code `4137`. Le module conserve une `pendingPromise` uniquement en mémoire et ignore le résultat si elle est nulle. Après mort du processus, cette promesse n’existe plus, même si on retarde la livraison du résultat natif.
- `expo-document-picker/src/index.ts` expose `getDocumentAsync`, sans méthode de résultat différé. ImagePicker possède un mécanisme distinct (`RegisterActivityContracts`, `pendingMediaPickingResult`, `getPendingResultAsync`) ; il n’a pas été transposé ou inventé pour DocumentPicker.
- `expo/android/src/main/java/expo/modules/ReactActivityDelegateWrapper.kt` attend `loadAppReady` avant de transmettre le résultat. Cette barrière est complétée lors de la préparation du chargement de l’app et ne garantit pas la disponibilité du contexte React. `ReactHostImpl.onActivityResult`, dans React Native, émet la SoftException et ne transmet pas le résultat lorsque ce contexte est absent. La recette reproduit encore ce diagnostic natif, avec une interface de reprise fonctionnelle.
- L’ancien callback du viseur attendait directement `importPhoto` puis naviguait. Aucun contexte d’import persistant ni trajet de reprise au démarrage ne pouvait rétablir la mission après perte du processus. Un simple retard de l’émulateur n’explique pas la disparition de cette mémoire.

Une recréation d’Activity avec le runtime/module encore vivants peut conserver la promesse ; le résultat suit alors le pipeline normal. Un remontage React est couvert par la session indépendante du viseur. Une annulation reçue dans le runtime vivant nettoie l’intention et ne crée rien. Après mort du processus, DocumentPicker ne permet de récupérer ni la sélection ni la distinction entre sélection et annulation perdues : l’app affiche honnêtement un import interrompu et demande un nouveau choix explicite.

## Comportement corrigé

[`photo-import-session.ts`](../src/services/photo-import-session.ts) écrit avant l’ouverture du sélecteur une intention locale versionnée, limitée à la mission, au numéro de photo, à la source et à la date de départ. Le TTL est de 24 heures ; les valeurs invalides, futures, expirées et les champs supplémentaires sont rejetés et nettoyés. Aucun URI, fichier, GPS, identité ou autorisation de dépôt n’est persisté dans cette intention.

Le processus vivant conserve le résultat normalisé malgré le démontage du viseur ou du navigateur. [`PhotoImportNavigator`](../src/components/photo-import-navigator.tsx) attend la disponibilité d’Expo Router, vérifie que la mission existe et consomme l’événement une seule fois avant de naviguer vers la revue. Seul le résultat vivant du pipeline normal reçoit l’autorisation temporaire de capture. L’origine `imported`, la date et le GPS séparé restent transmis comme auparavant ; aucune sauvegarde ou soumission supplémentaire n’est ajoutée par la reprise.

Après redémarrage, l’écran affiche l’archive lorsqu’elle est disponible, la mission, le numéro de photo, l’explication de la perte de sélection, « Réessayer l’import » et « Continuer sans importer ». Aucun picker ni menu ne s’ouvre automatiquement. Le contexte persiste jusqu’au réessai ou à l’abandon explicite, y compris Retour/fermeture depuis cet écran. La réussite, l’annulation ou l’erreur d’un nouvel import nettoient l’intention. Un stockage défaillant ne bloque pas le démarrage et une écriture refusée empêche l’ouverture d’un import dont la reprise ne pourrait être préparée.

Le viseur bloque un second import et le bouton Retour de son Activity pendant la courte fenêtre de lancement/traitement. Le sélecteur Android garde son propre bouton Retour pour annuler. L’ancre Expo Router `(tabs)` assure un accueil sous le viseur lors d’une entrée directe. La fermeture dispose aussi d’un repli vers l’accueil si aucune route précédente n’existe.

Les modules EXIF/HEIF, géolocalisation et transactions du carnet du worker GPS n’ont pas été modifiés. Les sélecteurs privés et les permissions générales Photos restent inchangés.

## Vérifications automatiques

Node `22.23.5`, via `/Users/eliebrosset/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin` :

| Vérification | Résultat |
| --- | --- |
| `npx tsc --noEmit` | Passe |
| `npm run lint` | Passe, sans avertissement |
| `npm test -- --runInBand` | 258 tests Node et 142 tests Jest, 38 suites Jest, tous passent |
| `npx expo export --platform android --no-bytecode --output-dir /tmp/parisgo-android-reprise-export-delivered` | Passe ; vérifie le bundle JS Android |
| `git diff --check` | Passe |

Les régressions exécutent la session réelle avec stockage/sélecteur contrôlés, son intégration au navigateur et le viseur rendu : intention écrite avant choix, import simultané refusé, processus neuf, remontage, résultat tardif, répétition/consommation unique, annulation et seconde tentative, stockage indisponible, échec de conversion, intention expirée/corrompue, mission absente, réessai/abandon/Retour explicites et absence d’autorisation de fichier depuis le disque. La suite existante de sauvegarde automatique de la revue reste verte. Le test d’interface de reprise a aussi été exécuté contre le fichier original du viseur au SHA `f7ac1d9` : il échoue sur l’absence de message/action de reprise, puis passe avec la correction. Les contrôles source existants ont été adaptés au déplacement de la navigation, sans remplacer ces tests exécutables.

Logs locaux : `/tmp/parisgo-android-reprise-tests-final.log`, `/tmp/parisgo-android-reprise-export-final.log`, `/tmp/parisgo-android-reprise-baseline-red.log`.

## Recette Android native

Émulateur Pixel 9 `emulator-5554`, Android 16/API 36, RAM 2 Go, image `google/sdk_gphone64_arm64/emu64a:16/BE4B.251210.005/14574095:user/release-keys`. Binaire Debug existant `fr.youplala.repriseparis` `1.0.0(1)`, target 36, fourni et confirmé par le coordinateur ; SHA-256 de son `base.apk` communiqué au passage de relais : `e194689a82073751e8a390d1acb63e98cb342ecebc9fe1eed34973be8607eb78`. Aucune recompilation ni installation n’a été nécessaire : le code de cette branche a été chargé via Metro `8106`.

Les scénarios de mort emploient réellement `am kill fr.youplala.repriseparis` avec `com.google.android.documentsui/...PickActivity` au premier plan. Les relevés `pidof` sont vides après la commande, avant le retour. Les `force-stop` de préparation du port/rechargement ne sont pas utilisés comme preuve de mort en arrière-plan.

| Scénario | Observation |
| --- | --- |
| Mort pendant Fichiers, puis choix JPEG, code `c27eb84` | PID `18343` disparu, retour dans `19917`, résultat `4137/-1` avant contexte React ; écran de reprise de la mission `143`, photo `1`, sans faux succès ni réouverture ; 11 captures inchangées |
| Réessai explicite puis Retour du sélecteur, code `c27eb84` | Retour au viseur utilisable, intention supprimée, 11 captures, aucune nouvelle revue |
| Nouvel import JPEG normal, code `c27eb84` | Une seule capture `143-1796067273909`, `imported=true`, `simulated=false`, fichier JPEG durable présent ; intention supprimée ; relevé ultérieur toujours 12 captures et aucun doublon |
| Remplacement de cette seule photo de test | « Choisir une autre photo » supprime cette capture/fichier ; retour à 11 captures et tous les objets initiaux inchangés |
| Mort pendant Fichiers puis Retour sans sélection, code `c27eb84` | PID `19917` disparu, retour dans `22556`, résultat `4137/0`, données nulles, avant React ; écran d’interruption honnête, contexte conservé, 11 captures inchangées |
| Retour au premier plan sur l’écran de reprise | Même intention et même contexte présents, aucun picker automatique, aucune capture ajoutée |
| « Continuer sans importer », puis Retour Android | Intention supprimée, viseur puis accueil « Explorer Paris » utilisables, aucun menu ni revue rouverts |

Les essais précédents ont aussi reproduit le même résultat perdu sur `9849 → 11564` et `15075 → 18343`. Un premier import normal synthétique `143-1796066902521` a été créé une seule fois puis supprimé via la même action de l’app. Ces deux identifiants sont propres à cette recette ; aucune capture du worker candidat n’a été supprimée.

La tentative `am kill` immédiatement après Home sur l’écran de reprise n’a pas supprimé le PID `22556` : elle n’est donc pas comptée comme preuve d’une seconde mort sur cet écran. La persistance de l’intention jusqu’au choix est vérifiée par le relevé natif et par les tests de stockage/redémarrage ; les morts natives validées sont celles effectuées pendant Fichiers.

Les preuves locales se trouvent dans `/tmp/parisgo-android-reprise-evidence/`, notamment `death3-*` (mort et sélection), `death4-*` (mort et annulation), `recovery-remount-*`, `final-retry-cancel-*`, `final-normal-*` et `final-retake-*`. Les fichiers JSON de contrôle contiennent seulement l’intention et les identifiants/indicateurs/empreintes du carnet ; aucune requête d’identité ou de consentement n’a été effectuée et aucune copie complète de base n’a été conservée. Les 11 captures initiales ont été comparées par identifiant et empreinte de leur objet complet : aucun objet manquant ou modifié.

Captures d’écran : `death3-recovery.png`, `final-normal-review.png`, ainsi que les relevés d’accessibilité correspondants. Les images choisies sont les fixtures synthétiques `parisgo-gps-48.857-2.349.jpg` de la recette existante ; aucune photo personnelle n’a été sélectionnée. Aucune soumission, même à blanc, ni ouverture volontaire du formulaire officiel n’a eu lieu pendant cette recette.

## Restitution et limites

`debug_http_host` a été remis à `localhost:8115`. La redirection `8106` et le seul Metro de cette recette ont été arrêtés ; les redirections initiales `8791`, `8099`, `8081`, `8101`, `8115` sont conservées à l’identique, et les serveurs `8115`/`8791` étaient toujours à l’écoute. Les serveurs/tunnels utilisateur `8101`/`8102` n’ont pas été pilotés. Le candidat a été relancé sur son Metro ; le helper Android de cette workspace est arrêté et l’émulateur reste démarré, disponible pour le smoke consolidé. La copie de fixture propre à cette recette a été supprimée, ainsi que ses deux captures via l’app ; aucune désinstallation, aucun `pm clear`, aucune restauration globale de base/Photos/AsyncStorage n’a été effectué. La clé d’intention était absente dans le relais initial et est de nouveau absente. La comparaison finale (`preservation-summary.json`, puis contrôle `restored-candidate-state.json`) retrouve les 11 captures initiales sans ajout, perte ou modification.

Aucun EAS, APK de diffusion, TestFlight, signature ou secret n’a été utilisé. L’export JS ne remplace pas une compilation native. Aucun téléphone Android physique ni test iOS de cette correction n’a été exécuté dans cette mission ; la recette iOS du candidat appartient au worker natif. La recréation d’Activity seule n’a pas été provoquée séparément sur l’émulateur ; le remontage et les résultats tardifs ont été testés en intégration JS, et la mort réelle du processus en natif. La sélection Fichiers perdue après mort du processus reste irrécupérable avec ce SDK : le résultat garanti et vérifié est un écran exploitable permettant de choisir à nouveau, jamais une sélection prétendument sauvée.
