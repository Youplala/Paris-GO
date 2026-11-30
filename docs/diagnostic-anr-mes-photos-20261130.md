# ANR de focus dans Mes photos — diagnostic du 30 novembre 2026

Conclusion : **un seul ANR est confirmé ; sa cause n’est pas isolée**. Il s’agit d’un retard transitoire de traitement du focus pendant l’ouverture d’une fenêtre, accompagné de retards importants du rendu et d’une forte contention système. La pile Inspector est postérieure à l’acquittement du focus et ne suffit pas à attribuer l’incident au débogueur. La comparaison native courte ne reproduit pas l’ANR, mais n’atteint pas la charge initiale ; elle ne constitue donc ni une correction ni une preuve d’absence de défaut applicatif. Aucun patch applicatif, SDK, permission ou animation n’a été modifié.

Source examinée et exécutée : `716b25b18caff83a674ee950e5e2b9b6c677e82c`, sur la branche isolée `Youplala/parisgo-android-anr-diagnostic`. Le worktree candidat est resté au même SHA. Ce document est la seule modification du dépôt pour ce diagnostic.

## Épisode établi

Sources primaires : `/tmp/parisgo-candidat-evidence/android-cleanup-anr.txt`, `android-cleanup-lastanr.txt`, `android-anr-pid30227-full.log` et `android-anr-dropbox-full.txt`. La lecture directe de `/data/anr` était refusée ; aucun contournement n’a été tenté.

| Heure locale | Observation |
| --- | --- |
| 20:55:10,692–11,908 | Installation d’un callback de fenêtre dans le PID `30227` |
| 20:55:16,287 et 18,217 | `SurfaceSyncGroup` ne reçoit pas une transaction prête dans les 1 000 ms |
| 20:55:19,902 | Frame signalée à 6 292 ms ; intervalle traversal → draw de 3 349 ms et attente entre mise en file et démarrage du RenderThread de 2 467 ms |
| 20:55:21,261 | `InputDispatcher` : attente de 5 108 ms pour `FocusEvent(hasFocus=false)` sur la fenêtre `99db46d` |
| 20:55:21,920 | Frame signalée à 10 955 ms, intervalle traversal → draw de 7 541 ms ; même `FrameTimelineVsyncId` que la ligne précédente de frame, donc pas deux observations indépendantes à additionner |
| 20:55:22,697 | L’événement de focus a finalement été traité, durée rapportée de 7 382 ms |
| 20:55:24,170 | Début du prélèvement des piles, **après cet acquittement** |
| 20:55:40,497 | Rapport ActivityManager, ErrorId `fbb79e23-2889-42f3-9953-56f142c89507` |

Les lignes WindowManager et ActivityManager décrivent le même épisode. Le dialogue réaffiché après « Wait » n’établit pas un deuxième ANR ; le coordinateur et le worker natif ont confirmé qu’aucun second ErrorId/horodatage distinct n’était identifié.

Au prélèvement tardif, `main` est inventorié avec l’état noyau `R`, sa pile passant par `art::ConditionVariable::WaitHoldingLocks`, `CheckJNI::NewDirectByteBuffer`, `JByteBuffer::wrapBytes` et `InspectorPackagerConnection::Impl::handleProxyMessage`. Cela montre une attente ART dans un échange Inspector au moment échantillonné, sans propriétaire de verrou ni cycle de deadlock identifié. Cela ne montre pas une attente réseau, une suppression de fichier ou un blocage du callback de menu à l’heure du timeout. Les threads JS principal, native, Expo AsyncFunctionQueue et RenderThread sont alors en attente de travail/poll ; ces piles tardives et non atomiques n’excluent pas un blocage antérieur.

Les sources **installées** de React Native `0.88.1` expliquent pourquoi Inspector peut apparaître sans requête utilisateur DevTools : `CxxInspectorPackagerConnection.kt` programme les callbacks WebSocket sur `Handler(Looper.getMainLooper())`, `InspectorPackagerConnection.cpp` répond notamment à `getPages`, et `JCxxInspectorPackagerConnectionWebSocket.cpp` enveloppe les octets dans un ByteBuffer direct. Le middleware Metro `Device.js` émet `getPages` chaque seconde. Cette explication du chemin observé n’établit pas qu’il ait causé le retard initial.

La pression CPU `some avg10=78.49`, l’I/O et la pagination sont réelles dans le rapport. La fenêtre de consommation détaillée est toutefois **postérieure au déclenchement** : 20:55:22,532–40,472, incluant la collecte des piles. Elle rapporte `media.swcodec` à 118 % d’un cœur, l’app à 24 %, `kswapd0` à 14 %, un total de 82 %, et 3 674 défauts majeurs pour l’app ; l’app présente 651 432 Ko RSS et 316 496 Ko de swap virtuel. Cette charge peut contribuer aux retards, mais ne permet pas de désigner son origine ou de conclure « émulateur lent, pas de bug app ». Aucun build/export n’était en cours à 20:55 selon la chronologie confirmée du candidat ; une compilation concurrente n’est pas retenue comme explication.

## Hypothèses et chemin applicatif

Les hypothèses considérées avant la comparaison étaient :

1. Contention de rendu/ordonnancement et coût du flux H.264 : à code/données identiques, changer seulement le flux doit changer la charge et éventuellement les retards de focus.
2. Transition entre le Modal du menu et l’Alert de confirmation : si elle est en cause, ouvrir/fermer le menu et passer à la confirmation ne doivent pas avoir le même comportement sous la même charge.
3. Interaction Inspector/ART/GC : elle devrait se corréler au blocage **pendant** le timeout ; une pile après acquittement ne suffit pas.
4. Blocage JS, fichier ou persistance : il faudrait identifier le travail long ou le verrou correspondant dans ce chemin, et le distinguer de l’attente d’une fenêtre native.

Dans [`FieldbookScreen`](../src/screens/fieldbook/index.tsx), toucher une photo appelle `openMenu`, calcule ses actions, puis met à jour le menu. [`useActionMenu`](../src/components/action-menu.tsx) affiche un `Modal` React Native, donc un Dialog Android natif et une transition normale de focus. Choisir « Supprimer » ferme ce menu et appelle `Alert.alert` dans le même callback ; la suppression réelle ne commence qu’après le bouton final de confirmation. Le geste initial rapporté était l’ouverture du premier menu du 12 mai, après suppression d’une démo et défilement, sans dépôt en vol. Le callback d’ouverture ne lance donc pas lui-même l’encodage ni la suppression du fichier. D’autres travaux concurrents de l’app restent possibles ; il ne s’agit pas d’une exclusion générale de FS/JS.

`deleteCapture` passe par le store sérialisé, l’écriture AsyncStorage puis le retrait du fichier privé avec rollback en cas d’échec. Aucune modification spéculative du store, du menu ou de la navigation n’est justifiée par les piles disponibles. La succession Modal → Alert reste un chemin à observer, pas un défaut prouvé à masquer par un délai ou par la suppression des animations.

## Comparaison native contrôlée

Après cession explicite de la ressource : Pixel 9 `emulator-5554`, Android 16/API 36, RAM 2 Go, binaire Debug existant et Metro `8115`, source `716b25b`. Aucune compilation, installation, ouverture de formulaire ou soumission n’a été effectuée. Les quatre captures du relais sont constantes pendant toutes les mesures ; aucune n’est supprimée. Le même processus `16703`, la même photo réelle du relais, les mêmes coordonnées validées par accessibilité et les mêmes actions sont utilisés dans les trois phases.

Chaque phase comporte quatre cycles : menu → Retour, menu → confirmation → Annuler, puis répétition de ces deux cycles. Les menus, la confirmation et le retour à « Photos · 4 » sont vérifiés après chaque étape. Le bouton final **SUPPRIMER n’est jamais pressé**. Le flux est la seule variation intentionnelle entre A et B ; le tracing et les relevés d’accessibilité sont présents dans toutes les phases.

| Phase / début local | Flux Orca | Cycles validés | CPU VM occupé moyen, hors iowait | Nouvel ANR de focus |
| --- | --- | --- | --- | --- |
| A / 21:11:54 | Arrêté | 4 | 16,49 % | Aucun détecté |
| B / 21:13:04 | H.264 actif | 4 | 27,35 % | Aucun détecté |
| A retour / 21:14:08 | Arrêté | 4 | 12,90 % | Aucun détecté |

Les iowaits moyens sont respectivement 0,37 %, 0,30 % et 0,14 %. Le calcul provient des différences de compteurs `/proc/stat` sur chaque phase, pas de `dumpsys cpuinfo` : ce dernier renvoyait une fenêtre ancienne, donc impropre à mesurer l’expérience courante. L’accès direct aux PSI CPU/mémoire était refusé ; il n’a pas été contourné. `top` confirme l’activité du codec dans B, mais les relevés encadrants ne constituent pas une mesure continue ni un maximum de son coût pendant les transitions.

Le retour A réduit la charge, ce qui confirme un coût d’observation/stream mesurable. Il n’établit pas un lien causal avec l’ANR original. La charge soutenue originale n’est pas reproduite, le catalogue ne contient plus les onze éléments de la recette initiale et les vues sont progressivement réchauffées. L’absence de réapparition sur douze cycles reste une observation limitée d’un symptôme non déterministe.

Les durées de parcours de 5–9 secondes dans le harnais incluent plusieurs invocations CLI et dumps `uiautomator` : **ce ne sont pas des latences UI**. Les traces atrace circulaires ont perdu des événements anciens (A : 331 000/515 256 entrées conservées/écrites ; B : 273 499/1 567 883 ; A retour : 329 191/487 219). Les statistiques des seules frames conservées ne permettent donc pas une comparaison complète des maxima/percentiles. Ce défaut de couverture est consigné ; il n’est pas transformé en preuve d’absence de frames lentes. Les traces, le flux et les captures ajoutent eux-mêmes de la charge.

Une tentative d’import servant à préparer une nouvelle fixture n’a créé aucune capture et a subi un changement de processus pendant le sélecteur. Elle a été abandonnée avant les mesures ; son intention a été nettoyée par « Continuer sans importer ». Elle n’est pas comptée comme un ANR ni comme une preuve concernant celui de 20:55. L’expérience a ensuite utilisé uniquement le relais existant, sans ajouter artificiellement de charge pour forcer le symptôme.

## Preuves, restitution et suite proportionnée

Résultats locaux : `/tmp/parisgo-anr-evidence/`, en particulier `A-summary.json`, `B-summary.json`, `A_return-summary.json`, leurs logs, relevés d’accessibilité et traces, `lastanr-after.txt`, `preservation.json`, `debug-host-final.txt`, `reverses-final.txt` et `helpers-final.json`. Le détecteur historique `python3 /tmp/parisgo-anr-replay.py` retourne 1 sur l’ANR capturé ; le harnais `/tmp/parisgo-anr-trial.py` vérifie les transitions et s’arrête si un nouveau timeout apparaît. Ce replay détecte le symptôme capturé, ce n’est pas un test de régression applicative reproduisant causalement l’ANR.

Après les essais, `lastanr` référence toujours le seul épisode de 20:55. Les quatre objets du carnet sont identiques par identifiant et empreinte complète au relais courant : `143-1796054218104`, `143-1796054158044`, `143-1796054101882`, `143-1796053803048`. L’intention d’import est absente, comme au départ. Aucune restauration globale de base, aucun accès Photos, aucun effacement de données ni changement de migration normale n’a été fait.

Le helper de cette workspace est arrêté, sa liste de sessions est vide et l’émulateur reste démarré/libre. `debug_http_host=localhost:8115` et les reverses `8791/8099/8081/8101/8115` sont inchangés ; Metro `8115` et fixture `8791` sont toujours à l’écoute. Les services utilisateur `8101/8102` et l’aperçu `4188` n’ont pas été pilotés. Aucun client DevTools/CDP supplémentaire n’a été connecté pendant les mesures ; Inspector/Metro est resté constant.

**Décision : aucun patch applicatif étayé, aucune résolution revendiquée.** La preuve établit un retard de focus/rendu sous contention, sans isoler le composant responsable. Il n’y a pas de motif pour relancer des suites globales ou inventer un nouveau correctif SDK ; les gates du candidat `716b25b` fournies par le coordinateur ne sont pas présentées comme réexécutées ici. Aucun appareil physique n’a été validé par cette mission. Le seul smoke supplémentaire utile, lors de la recette physique déjà prévue avec un build autorisé, est le même parcours sur une photo synthétique après imports/défilement : ouvrir son menu, annuler, rouvrir, confirmer la suppression de cette seule photo et vérifier focus, réactivité et carnet. Cela couvre le risque résiduel sans annoncer qu’un binaire de diffusion ou un test physique a déjà résolu l’ANR.
