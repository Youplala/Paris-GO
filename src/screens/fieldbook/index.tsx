import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from '@/components/symbol';
import { useCallback, useMemo, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Illustrations } from '@/constants/illustrations';
import { CONTRIBUTION_LOCATION_NOTICE } from '@/constants/legal';
import { useActionMenu, type MenuAction } from '@/components/action-menu';
import { BadgeShelf } from '@/components/badge-shelf';
import { ContributionStatusStrip } from '@/components/contribution-status-strip';
import { NextWalkPrompt } from '@/components/next-walk-prompt';
import { PrimaryButton } from '@/components/primary-button';
import { PublicationStatusPill } from '@/components/publication-status-pill';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useStations } from '@/providers/stations-provider';
import { computeBadges } from '@/services/badges';
import { AlbumCoverCard } from '@/components/album-cover-card';
import {
  Fonts,
  Kicker,
  Palette,
  Radius,
  Spacing,
  TabBarClearance,
  Typography,
} from '@/constants/theme';
import { useAlbumReferences } from '@/hooks/use-album-references';
import { useComparisonShare } from '@/hooks/use-comparison-share';
import { usePlaceName } from '@/hooks/use-place-name';
import { shareReprise } from '@/services/share-reprise';
import { archiveCredit, shareMessage } from '@/utils/share-message';
import { albumTitleStore } from '@/services/album-title-store';
import type { AlbumTitles } from '@/services/album-titles';
import { albumDayKey, defaultAlbumTitle, groupCapturesIntoAlbums, suggestNextPhoto } from '@/services/albums';
import { deleteCapture, getSavedCaptures, type SavedCapture } from '@/services/fieldbook';
import { getFieldbookViewState } from '@/services/fieldbook-view-state';
import {
  capturePublicationStatus,
  contributionSummary,
  countPublicationStatuses,
  PUBLICATION_LABELS,
  type CapturePublicationStatus,
} from '@/services/official-publication';

const FILTER_HINTS: Partial<Record<CapturePublicationStatus, string>> = {
  draft: 'Gardées sur votre téléphone, pas encore envoyées. Touchez une photo, puis « Contribuer à l’Observatoire ».',
  received: 'Reçues par l’Observatoire. La modération peut prendre plusieurs jours ; Paris GO vous préviendra dès leur publication.',
  published: 'Visibles dans le relevé public de l’Observatoire. Touchez une photo, puis « Voir la fiche publique ».',
  uncertain: 'Envoi tenté sans confirmation. Vérifiez auprès de l’Observatoire avant tout nouvel envoi, pour éviter un doublon.',
};

const isStatus = (value?: string): value is CapturePublicationStatus =>
  value === 'draft' || value === 'received' || value === 'published' || value === 'uncertain';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function formatDate(value: string) {
  return dateFormat.format(new Date(value));
}

export function FieldbookScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ view?: string; status?: string }>();
  const { width } = useWindowDimensions();
  const [captures, setCaptures] = useState<SavedCapture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [albumTitles, setAlbumTitles] = useState<AlbumTitles>({});
  // Les balades d'abord : c'est la façon la plus parlante de relire son carnet.
  const [view, setView] = useState<'albums' | 'photos'>(params.view === 'photos' || isStatus(params.status) ? 'photos' : 'albums');
  // Un filtre par statut plutôt qu'une liste de suivi à part : dix dépôts restent dix photos.
  const [statusFilter, setStatusFilter] = useState<CapturePublicationStatus | undefined>(
    isStatus(params.status) ? params.status : undefined,
  );
  // Onglet toujours monté : un lien (alerte de publication, rappel de l'accueil) qui y mène avec
  // un filtre doit l'appliquer même si l'écran était déjà ouvert.
  const [linkedStatus, setLinkedStatus] = useState(params.status);
  if (params.status !== linkedStatus) {
    setLinkedStatus(params.status);
    if (isStatus(params.status)) {
      setStatusFilter(params.status);
      setView('photos');
    }
  }

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setCaptures(await getSavedCaptures());
      setAlbumTitles(await albumTitleStore.list().catch(() => ({})));
    } catch {
      setError('Vos photos n’ont pas pu être ouvertes. Réessayez.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const compare = (capture: SavedCapture) => {
    router.push({
      pathname: '/capture-review',
      params: {
        captureId: capture.id,
        id: capture.stationId,
        frame: String(capture.frameIndex),
        uri: capture.imageUri ?? '',
        simulated: capture.simulated ? '1' : '0',
        imported: capture.imported ? '1' : '0',
        roll: capture.roll === undefined ? '' : String(capture.roll),
        pitch: capture.pitch === undefined ? '' : String(capture.pitch),
        resumed: '1',
        currentSaved: capture.assetId ? '1' : '0',
        currentPreparation: JSON.stringify(capture.preparation.current),
        referencePreparation: JSON.stringify(capture.preparation.reference),
        latitude: capture.coordinate ? String(capture.coordinate.latitude) : '',
        longitude: capture.coordinate ? String(capture.coordinate.longitude) : '',
        locationPrecision: capture.locationPrecision ?? '',
      },
    });
  };

  const resumeSubmission = (capture: SavedCapture) => {
    router.push({
      pathname: '/official-submit' as never,
      params: {
        captureId: capture.id,
        id: capture.stationId,
        frame: String(capture.frameIndex),
        uri: capture.imageUri ?? '',
        simulated: capture.simulated ? '1' : '0',
        imported: capture.imported ? '1' : '0',
        currentSaved: capture.assetId ? '1' : '0',
        currentPreparation: JSON.stringify(capture.preparation.current),
        referencePreparation: JSON.stringify(capture.preparation.reference),
        latitude: capture.coordinate ? String(capture.coordinate.latitude) : '',
        longitude: capture.coordinate ? String(capture.coordinate.longitude) : '',
      },
    });
  };

  // Une seule action : la carte avant/après, un petit texte et le lien partent ensemble.
  const share = (capture: SavedCapture) => {
    const reference = references.get(capture.id);
    const place = reference?.label
      ?? (capture.stationName ? placeName(capture.stationId, capture.stationName) : 'Paris');
    const beforeYear = reference?.year ?? 1970;
    const message = shareMessage({ place, beforeYear, mine: true });
    if (reference?.image && capture.imageUri) {
      void comparisonShare.share({
        title: place,
        before: reference.image,
        after: { uri: capture.imageUri },
        beforeYear,
        afterYear: capture.createdAt.slice(0, 4),
        beforeCredit: archiveCredit(beforeYear, reference.author),
        afterCredit: 'Ma reprise · Paris GO',
        message,
        fallbackImageUri: capture.imageUri,
      });
      return;
    }
    void shareReprise({ title: place, message, imageUri: capture.imageUri });
  };

  const confirmDelete = (capture: SavedCapture) => {
    Alert.alert(
      'Supprimer cette photo ?',
      'La copie privée dans Paris GO sera supprimée. La copie éventuellement enregistrée dans Photos restera intacte.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void deleteCapture(capture.id)
              .then(() => setCaptures((current) => current.filter((item) => item.id !== capture.id)))
              .catch(() =>
                Alert.alert('Suppression impossible', 'La photo n’a pas été supprimée.'),
              );
          },
        },
      ],
    );
  };

  const state = getFieldbookViewState(captures);
  const { findStation, findDetail, stations, refresh, refreshing } = useStations();
  const statusOf = useCallback(
    (capture: SavedCapture) => (capture.simulated ? undefined : capturePublicationStatus(capture, findDetail)),
    [findDetail],
  );
  const statusCounts = useMemo(() => countPublicationStatuses(captures, findDetail), [captures, findDetail]);
  // Ici « à contribuer » compte : c'est ce que la pastille de l'onglet annonce.
  const contributions = contributionSummary(statusCounts, { includeDraft: true });
  // Un filtre dont toutes les photos ont changé de statut (publiées entre-temps) ne laisse pas une grille vide.
  const activeFilter = statusFilter && statusCounts[statusFilter] > 0 ? statusFilter : undefined;
  const gridCaptures = activeFilter
    ? (state.kind === 'filled' ? state.captures : []).filter((capture) => statusOf(capture) === activeFilter)
    : state.kind === 'filled' ? state.captures : [];
  const openPublic = (capture: SavedCapture) => {
    if (capture.officialSubmissionId) router.push({ pathname: '/station/[id]', params: { id: capture.officialSubmissionId } });
  };
  const badges = useMemo(
    () => computeBadges(captures, (stationId) => findStation(stationId)?.frameCount),
    [captures, findStation],
  );
  const albums = useMemo(() => groupCapturesIntoAlbums(captures), [captures]);
  const showAlbums = view === 'albums';
  // Une seule photo aujourd'hui : la balade du jour attend sa deuxième photo, la plus proche possible.
  const realCaptures = useMemo(
    () => captures.filter((capture) => !capture.simulated && capture.imageUri)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [captures],
  );
  const todayKey = albumDayKey(new Date().toISOString());
  const todayCaptures = realCaptures.filter((capture) => albumDayKey(capture.createdAt) === todayKey);
  const todayCapture = todayCaptures.length === 1 ? todayCaptures[0] : undefined;
  const nextFrom = (todayCapture ?? realCaptures.find((capture) => capture.coordinate))?.coordinate;
  const nextPhoto = useMemo(() => suggestNextPhoto(stations, nextFrom), [stations, nextFrom]);
  const showNextWalk = Boolean(todayCapture) || albums.length === 0;
  const references = useAlbumReferences(captures);
  const placeName = usePlaceName();
  const menu = useActionMenu();
  const comparisonShare = useComparisonShare();
  const tileWidth = (width - Spacing.three * 2 - Spacing.twoHalf) / 2;

  const openMenu = (capture: SavedCapture) => {
    void Haptics.selectionAsync();
    const status = statusOf(capture);
    // Une photo reçue n'offre pas de nouvel envoi : la fiche montre son statut, sans risque de doublon.
    const contribution = status === 'published' && capture.officialSubmissionId
      ? { label: 'Voir la fiche publique', run: () => openPublic(capture) }
      : status === 'uncertain'
        ? { label: 'Vérifier le dépôt', run: () => resumeSubmission(capture) }
        : status === 'draft' || capture.simulated
          ? { label: 'Contribuer à l’Observatoire', run: () => resumeSubmission(capture) }
          : undefined;
    const actions: MenuAction[] = [
      { label: status === 'received' ? 'Voir la comparaison et le statut' : 'Comparer avec la photo d’archive', run: () => compare(capture) },
      ...(contribution ? [contribution] : []),
      { label: 'Partager', run: () => share(capture) },
      { label: 'Supprimer', run: () => confirmDelete(capture), destructive: true },
    ];
    menu.open(
      references.get(capture.id)?.label ?? capture.stationName ?? 'Reprise',
      actions,
      contribution && status !== 'published' ? CONTRIBUTION_LOCATION_NOTICE : undefined,
    );
  };


  return (
    <View style={styles.screen}>
      <ScreenHeader kicker="Paris GO" title="Mes photos" />
      {menu.element}
      {comparisonShare.card}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.parisBlue} />
          <Text style={styles.status}>Ouverture de vos photos…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <SymbolView name="exclamationmark.triangle.fill" size={30} tintColor={Palette.copper} />
          <Text style={styles.emptyTitle}>Photos indisponibles</Text>
          <Text style={styles.emptyCopy}>{error}</Text>
          <PrimaryButton label="Réessayer" onPress={() => void load()} style={styles.emptyAction} />
        </View>
      ) : state.kind === 'empty' ? (
        // Défile dès que le texte est agrandi : rien ne doit passer sous l'en-tête ou hors de l'écran.
        <ScrollView contentContainerStyle={styles.emptyScroll}>
          <Image source={Illustrations.emptyFieldbook} style={styles.emptyIllustration} contentFit="contain" />
          <Text style={styles.emptyTitle}>{state.title}</Text>
          <Text style={styles.emptyCopy}>{state.description}</Text>
          <PrimaryButton label="Choisir une photo de 1970" icon="arrow.right" onPress={() => router.navigate('/map')} style={styles.emptyAction} />
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          // Tirer pour relire le relevé public : c'est lui qui fait passer une photo à « Publiée ».
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={Palette.parisBlue} colors={[Palette.parisBlue]} />}>
          {/* Pas de ligne de résumé : le sélecteur compte déjà balades et photos, chaque
              couverture donne sa distance. Le haut de l'écran reste à deux rangées. */}
          {contributions.length ? (
            <ContributionStatusStrip
              items={contributions}
              active={activeFilter}
              onSelect={(status) => {
                setStatusFilter(status);
                setView('photos');
              }}
            />
          ) : null}

          {state.count > 0 ? (
            <View style={styles.segment}>
              <SegmentedControl
                value={view}
                onChange={(next) => {
                  setView(next);
                  if (next === 'albums') setStatusFilter(undefined);
                }}
                options={[
                  { value: 'albums', label: `Balades · ${albums.length}` },
                  { value: 'photos', label: activeFilter ? `Photos · ${gridCaptures.length}/${state.count}` : `Photos · ${state.count}` },
                ]}
              />
            </View>
          ) : null}

          {showAlbums ? (
            <View style={styles.albums}>
              {showNextWalk ? (
                <NextWalkPrompt
                  todayCapture={todayCapture}
                  suggestion={nextPhoto}
                  suggestionPlace={nextPhoto ? placeName(nextPhoto.station.id, nextPhoto.station.name) : undefined}
                  onOpenSuggestion={() => {
                    if (!nextPhoto) return;
                    router.push({ pathname: '/station/[id]', params: { id: nextPhoto.station.id } });
                  }}
                  onFindOnMap={() => router.navigate('/map')}
                />
              ) : null}
              {albums.map((album) => (
                <AlbumCoverCard
                  key={album.id}
                  album={album}
                  title={albumTitles[album.id] ?? defaultAlbumTitle(album)}
                  statuses={contributionSummary(countPublicationStatuses(album.captures, findDetail))}
                  onPress={() => router.push({ pathname: '/album/[id]', params: { id: album.id } })}
                />
              ))}
            </View>
          ) : (
            <View style={styles.grid}>
              {activeFilter && FILTER_HINTS[activeFilter] ? (
                <Text style={styles.filterHint}>{FILTER_HINTS[activeFilter]}</Text>
              ) : null}
              {gridCaptures.map((capture) => {
                const reference = references.get(capture.id);
                const status = statusOf(capture);
                return (
                  <Pressable
                    key={capture.id}
                    accessibilityHint="Ouvre les actions de cette photo"
                    accessibilityLabel={[reference?.label ?? capture.stationName ?? 'Photo', formatDate(capture.createdAt), status ? PUBLICATION_LABELS[status] : undefined].filter(Boolean).join(', ')}
                    accessibilityRole="button"
                    onPress={() => openMenu(capture)}
                    style={({ pressed }) => [styles.tile, { width: tileWidth }, pressed && styles.tilePressed]}>
                    <View style={[styles.tilePhoto, { height: tileWidth * 1.15 }]}>
                      {capture.imageUri ? (
                        <Image source={{ uri: capture.imageUri }} contentFit="cover" style={StyleSheet.absoluteFill} transition={200} />
                      ) : (
                        <View style={[StyleSheet.absoluteFill, styles.simulatedThumbnail]}>
                          <SymbolView name="iphone.gen3" size={24} tintColor={Palette.parisBlue} />
                          <Text style={styles.simulatedLabel}>DÉMO</Text>
                        </View>
                      )}
                      {reference?.image ? (
                        <View style={styles.tileInset}>
                          <Image source={reference.image} contentFit="cover" style={StyleSheet.absoluteFill} />
                        </View>
                      ) : null}
                      {status ? <PublicationStatusPill status={status} short style={styles.tileStatus} /> : null}
                    </View>
                    <Text style={styles.tileTitle} numberOfLines={2}>{reference?.label ?? capture.stationName ?? `Point ${capture.stationId}`}</Text>
                    <Text style={styles.tileMeta} numberOfLines={1}>{formatDate(capture.createdAt)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Les récompenses viennent après les souvenirs, jamais avant. */}
          <BadgeShelf badges={badges} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.fog },
  center: { flex: 1, padding: Spacing.four, alignItems: 'center', justifyContent: 'center' },
  emptyScroll: { flexGrow: 1, padding: Spacing.four, paddingBottom: TabBarClearance, alignItems: 'center', justifyContent: 'center' },
  status: { ...Typography.caption, marginTop: Spacing.two, color: Palette.inkSoft, fontFamily: Fonts.sans },
  emptyIllustration: { width: 160, height: 160 },
  emptyTitle: { ...Typography.title, marginTop: Spacing.three, color: Palette.ink, fontFamily: Fonts.display, fontWeight: '800', textAlign: 'center' },
  emptyCopy: { ...Typography.body, marginTop: Spacing.two, maxWidth: 320, textAlign: 'center', color: Palette.inkSoft, fontFamily: Fonts.sans },
  emptyAction: { marginTop: Spacing.four, alignSelf: 'stretch' },
  list: { paddingHorizontal: Spacing.three, paddingTop: Spacing.one, paddingBottom: TabBarClearance, gap: Spacing.three },
  filterHint: { ...Typography.caption, width: '100%', color: Palette.inkSoft, fontFamily: Fonts.sans },
  tileStatus: { position: 'absolute', top: Spacing.two, left: Spacing.two, maxWidth: '86%' },
  segment: {},
  albums: { gap: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.twoHalf },
  tile: { marginBottom: Spacing.two },
  tilePressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  tilePhoto: { borderRadius: Radius.medium, overflow: 'hidden', backgroundColor: Palette.blueMist },
  tileInset: { position: 'absolute', left: Spacing.two, bottom: Spacing.two, width: 52, height: 40, borderRadius: Radius.small, overflow: 'hidden', borderWidth: 2, borderColor: Palette.white, backgroundColor: Palette.archive },
  tileTitle: { ...Typography.caption, marginTop: Spacing.two, color: Palette.ink, fontFamily: Fonts.sans, fontWeight: '700' },
  tileMeta: { ...Typography.caption, color: Palette.inkSoft, fontFamily: Fonts.sans },
  simulatedThumbnail: { alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
  simulatedLabel: { ...Kicker, color: Palette.parisBlue },
});
