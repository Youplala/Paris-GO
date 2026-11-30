import * as Haptics from 'expo-haptics';
import type { ImageSource } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from '@/components/symbol';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BeforeAfterSlider } from '@/components/before-after-slider';
import { CaptureCelebration } from '@/components/capture-celebration';
import { IconButton } from '@/components/ui/icon-button';
import { PrimaryButton } from '@/components/primary-button';
import { PUBLICATION_TONES, PublicationStatusPill } from '@/components/publication-status-pill';
import { SIMULATED_CAMERA_IMAGE } from '@/constants/demo';
import { CONTRIBUTION_LOCATION_NOTICE } from '@/constants/legal';
import { Fonts, Kicker, Palette, Radius, Spacing, Typography } from '@/constants/theme';
import { useBhvpImages } from '@/hooks/use-bhvp-images';
import { useStationDetail } from '@/hooks/use-station-detail';
import {
  historicalReferenceForFrame,
  referenceUriOf,
  validatedHistoricalReferenceUri,
} from '@/services/camera-reference';
import {
  addCaptureToLibrary,
  deleteCapture,
  getSavedCaptures,
  saveCapture,
  type SavedCapture,
} from '@/services/fieldbook';
import { capturePublicationStatus, type CapturePublicationStatus } from '@/services/official-publication';
import { useStations } from '@/providers/stations-provider';
import { bhvpImageSource } from '@/services/bhvp-images';
import type { CaptureLocation } from '@/services/review-status';
import { formatContributorName } from '@/utils/community-stats';
import { usePlaceName } from '@/hooks/use-place-name';
import { useComparisonShare } from '@/hooks/use-comparison-share';
import { shareReprise } from '@/services/share-reprise';
import { archiveCredit, shareMessage } from '@/utils/share-message';

export function ReviewScreen() {
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const {
    id,
    frame,
    referenceUri,
    uri,
    simulated,
    latitude,
    longitude,
    locationPrecision,
    captureId,
    resumed,
    currentSaved,
    currentPreparation,
    referencePreparation,
    imported,
    takenAt,
  } = useLocalSearchParams<{
    id: string;
    frame?: string;
    referenceUri?: string;
    uri?: string;
    simulated?: string;

    latitude?: string;
    longitude?: string;
    locationPrecision?: string;
    captureId?: string;
    resumed?: string;
    currentSaved?: string;
    currentPreparation?: string;
    referencePreparation?: string;
    /** '1' : photo importée (photothèque, fichiers) plutôt que prise dans le viseur. */
    imported?: string;
    takenAt?: string;
  }>();
  const isImported = imported === '1';
  const { detail } = useStationDetail(id);
  const [saved, setSaved] = useState(resumed === '1');
  const [inLibrary, setInLibrary] = useState(currentSaved === '1');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [savedCaptureUri, setSavedCaptureUri] = useState<string | undefined>(
    resumed === '1' ? uri : undefined,
  );
  const [savedCaptureId, setSavedCaptureId] = useState<string | undefined>(captureId);
  const [savedCoordinate, setSavedCoordinate] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [comparisonActive, setComparisonActive] = useState(false);
  const [celebrationDone, setCelebrationDone] = useState(false);
  const [savedCapture, setSavedCapture] = useState<SavedCapture>();
  const { findDetail } = useStations();
  const placeName = usePlaceName();
  const comparisonShare = useComparisonShare();
  const insets = useSafeAreaInsets();
  // Relu à chaque retour sur la fiche : le formulaire officiel peut avoir changé le statut entre-temps.
  useFocusEffect(
    useCallback(() => {
      if (!savedCaptureId) return;
      let cancelled = false;
      void getSavedCaptures()
        .then((captures) => {
          if (!cancelled) setSavedCapture(captures.find((capture) => capture.id === savedCaptureId));
        })
        .catch(() => undefined);
      return () => { cancelled = true; };
    }, [savedCaptureId]),
  );
  const isSimulated = simulated !== '0';
  const publicationStatus: CapturePublicationStatus | undefined = savedCapture && !isSimulated
    ? capturePublicationStatus(savedCapture, findDetail)
    : undefined;
  const isArchiveSector = detail?.kind === 'archive-1970';
  const { images: archiveImages } = useBhvpImages(
    isArchiveSector ? detail?.archiveLinks : undefined,
  );
  const stationImages = archiveImages.length > 0 ? archiveImages : detail?.images ?? [];

  const requestedFrame = Number.parseInt(frame ?? '0', 10);
  const historicalReference = historicalReferenceForFrame({
    images: stationImages,
    recaptureImage: detail?.recaptureImage,
    referenceImage: detail?.referenceImage,
    requestedFrame,
  });
  const frameIndex = historicalReference.frameIndex;
  const transportedReferenceUri = validatedHistoricalReferenceUri({
    candidateUri: referenceUri,
    images: stationImages,
    recaptureImage: detail?.recaptureImage,
    referenceImage: detail?.referenceImage,
  });
  const referenceImage =
    transportedReferenceUri
      ? bhvpImageSource(transportedReferenceUri)
      : historicalReference.image;
  const currentImage: ImageSource | undefined = uri
    ? { uri }
    : isSimulated
      ? SIMULATED_CAMERA_IMAGE
      : detail?.recaptureImage;
  const latitudeValue = Number(latitude);
  const longitudeValue = Number(longitude);
  const captureLocation: CaptureLocation | undefined =
    Number.isFinite(latitudeValue) &&
    Number.isFinite(longitudeValue) &&
    (locationPrecision === 'precise' || locationPrecision === 'approximate')
      ? { latitude: latitudeValue, longitude: longitudeValue, precision: locationPrecision }
      : undefined;

  // Une nouvelle prise (pas une photo rouverte depuis Mes photos) s'enregistre toute seule.
  const isFresh = resumed !== '1' && !captureId;
  const [freshCapture, setFreshCapture] = useState<SavedCapture>();

  const save = async () => {
    setSaving(true);
    setSaveError(undefined);
    try {
      // Photos attend la fin de l'animation : sa demande d'autorisation ne la coupe pas.
      const { capture, savedToLibrary } = await saveCapture({
        stationId: id,
        // Le nom lisible (rue, arrondissement) plutôt que le numéro de secteur.
        stationName: detail ? placeName(id, detail.name) : undefined,
        stationAddress: detail?.address,
        frameIndex,
        imageUri: uri || undefined,
        simulated: isSimulated,
        imported: isImported,

        coordinate: captureLocation
          ? { latitude: captureLocation.latitude, longitude: captureLocation.longitude }
          : undefined,
        locationPrecision: captureLocation?.precision,
        takenAt: takenAt || undefined,
      }, { library: false });
      setFreshCapture(capture);
      setInLibrary(savedToLibrary);
      setSavedCaptureUri(capture.imageUri);
      setSavedCaptureId(capture.id);
      setSavedCoordinate(capture.coordinate);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSaved(true);
    } catch {
      setSaveError('La photo n’a pas pu être ajoutée à Mes photos.');
    } finally {
      setSaving(false);
    }
  };

  const openObservatoire = () => {
    const captureUri = savedCaptureUri ?? uri ?? '';
    router.push({
      pathname: '/official-submit' as never,
      params: {
        id,
        captureId: savedCaptureId ?? '',
        frame: String(frameIndex),
        referenceUri: referenceUriOf(referenceImage) ?? '',
        uri: captureUri,
        simulated: isSimulated ? '1' : '0',
        imported: isImported ? '1' : '0',
        currentSaved: saved && inLibrary ? '1' : '0',
        currentPreparation: currentPreparation ?? '',
        referencePreparation: referencePreparation ?? '',
        latitude: savedCoordinate
          ? String(savedCoordinate.latitude)
          : captureLocation
            ? String(captureLocation.latitude)
            : '',
        longitude: savedCoordinate
          ? String(savedCoordinate.longitude)
          : captureLocation
            ? String(captureLocation.longitude)
            : '',
      },
    });
  };

  // La carte avant/après, un petit texte et le lien, d'un seul geste.
  const share = () => {
    const imageUri = savedCaptureUri ?? uri;
    const beforeYear = detail?.year ?? 1970;
    const message = shareMessage({ place: placeTitle, beforeYear, mine: true });
    if (referenceImage && imageUri) {
      void comparisonShare.share({
        title: placeTitle,
        before: referenceImage,
        after: { uri: imageUri },
        beforeYear,
        afterYear: captureYear,
        beforeCredit: archiveCredit(beforeYear, archiveAuthor),
        afterCredit: 'Ma reprise · Paris GO',
        message,
        fallbackImageUri: imageUri,
      });
      return;
    }
    void shareReprise({ title: placeTitle, message, imageUri });
  };

  // Si l'archive ne se charge pas (hors ligne), on n'attend pas la fête indéfiniment.
  const hasReference = Boolean(referenceImage);
  useEffect(() => {
    if (resumed === '1' || hasReference) return;
    const timer = setTimeout(() => setCelebrationDone(true), 5000);
    return () => clearTimeout(timer);
  }, [hasReference, resumed]);

  const archiveMetadata = isArchiveSector ? detail?.archiveMetadata[frameIndex] : detail?.referenceMetadata;
  const placeTitle = detail ? placeName(id, detail.name) : 'Point de vue';
  const archiveAuthor = archiveMetadata?.author && !/non identifi/i.test(archiveMetadata.author)
    ? formatContributorName(archiveMetadata.author)
    : undefined;
  // L'année de la photo : celle de sa prise pour une photo importée, sinon celle d'aujourd'hui.
  const captureYear = Number(((savedCapture ?? freshCapture)?.createdAt ?? takenAt ?? '').slice(0, 4)) || new Date().getFullYear();
  const yearsApart = captureYear - (detail?.year ?? 1970);
  // La fête n'a lieu qu'une fois, juste après la prise de vue ; jamais en rouvrant Mes photos.
  const celebrate = resumed !== '1' && !celebrationDone;

  // La photo ne doit jamais se perdre : elle est gardée dès l'arrivée, une seule fois, sans
  // bouton à toucher. On laisse un instant à la fiche du lieu pour que la photo porte son nom.
  const autoSaveStarted = useRef(false);
  const [detailWaitOver, setDetailWaitOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDetailWaitOver(true), 2500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!isFresh || autoSaveStarted.current || (!detail && !detailWaitOver)) return;
    autoSaveStarted.current = true;
    void save();
    // `save` lit les valeurs de la prise, figées à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFresh, detail, detailWaitOver]);

  // Puis la copie facultative dans Photos, une fois l'animation terminée.
  const libraryAsked = useRef(false);
  useEffect(() => {
    // Une photo importée vient déjà de la photothèque ou des fichiers : pas de doublon dans Photos.
    if (celebrate || !freshCapture || isSimulated || isImported || libraryAsked.current) return;
    libraryAsked.current = true;
    void addCaptureToLibrary(freshCapture)
      .then(({ savedToLibrary }) => setInLibrary(savedToLibrary))
      .catch(() => undefined);
  }, [celebrate, freshCapture, isSimulated, isImported]);

  // « Refaire » remplace la prise : sans cela, chaque essai laisserait un doublon dans Mes photos.
  const retake = () => {
    if (isFresh && savedCaptureId) void deleteCapture(savedCaptureId).catch(() => undefined);
    router.back();
  };

  // « Plus tard » ferme la revue et le viseur : retour à la fiche du lieu.
  const later = () => {
    void Haptics.selectionAsync();
    if (router.canDismiss()) router.dismiss(2);
    else router.back();
  };

  return (
    <View style={styles.screen}>
      {comparisonShare.card}
      <ScrollView
        scrollEnabled={!comparisonActive}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {/* La comparaison est le sujet de l'écran : grande, bord à bord, les boutons posés dessus. */}
        <View>
          {referenceImage && currentImage ? (
            <BeforeAfterSlider
              before={referenceImage}
              after={currentImage}
              beforeLabel={String(detail?.year ?? 1970)}
              afterLabel={isSimulated ? 'DÉMO' : String(captureYear)}
              borderRadius={0}
              height={Math.round(windowHeight * 0.52)}
              labelsPosition="bottom"
              onInteractionChange={setComparisonActive}
            />
          ) : (
            <View style={[styles.comparisonPlaceholder, { height: Math.round(windowHeight * 0.52) }]} />
          )}
          {/* Sous Android, l'écran va jusqu'en haut : les boutons descendent sous la barre d'état. */}
          <View pointerEvents="box-none" style={[styles.overlay, Platform.OS === 'android' && { top: insets.top + Spacing.two }]}>
            <IconButton icon="xmark" variant="media" accessibilityLabel="Fermer" onPress={() => router.back()} />
            <IconButton icon="square.and.arrow.up" variant="media" accessibilityLabel="Partager" onPress={() => void share()} />
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.kicker}>{isSimulated ? 'APERÇU' : `${yearsApart} ANS PLUS TARD`}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {isSimulated ? 'Voici l’aperçu.' : 'Bravo, c’est refait !'}
          </Text>
          <Text style={styles.place}>
            {placeTitle}
            {archiveAuthor ? ` · par ${archiveAuthor}` : ''}
          </Text>

          {!isSimulated && !captureLocation ? (
            <View style={styles.notice}>
              <SymbolView name="location.slash" size={16} tintColor={Palette.go} />
              <Text style={styles.noticeText}>Position non enregistrée : le formulaire officiel vous la demandera.</Text>
            </View>
          ) : null}

          <SaveStatus
            saving={saving || (isFresh && !saved && !saveError)}
            saved={saved}
            error={saveError}
            simulated={isSimulated}
            inLibrary={inLibrary}
            onRetry={() => void save()}
          />

          {publicationStatus && publicationStatus !== 'draft' ? (
            <View style={styles.contribute}>
              {publicationStatus === 'uncertain' ? <Text style={styles.help}>{CONTRIBUTION_LOCATION_NOTICE}</Text> : null}
              <PublicationStatusCard
                status={publicationStatus}
                trackable={Boolean(savedCapture?.officialSubmissionId)}
                onOpenPublic={() => {
                  if (savedCapture?.officialSubmissionId) {
                    router.push({ pathname: '/station/[id]', params: { id: savedCapture.officialSubmissionId } });
                  }
                }}
                onVerify={openObservatoire}
              />
            </View>
          ) : (
            // La contribution vient ensuite : facultative, mais c'est l'action de l'écran.
            <View style={styles.contribute}>
              <PrimaryButton
                label="Contribuer à l’Observatoire"
                icon="paperplane.fill"
                loading={saving}
                disabled={!saved}
                onPress={openObservatoire}
              />
              <Text style={styles.help}>{CONTRIBUTION_LOCATION_NOTICE}</Text>
            </View>
          )}

          <View style={styles.secondaryActions}>
            {isFresh ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Votre photo reste dans Mes photos"
                disabled={!saved}
                onPress={later}
                style={({ pressed }) => [styles.secondaryAction, !saved && styles.disabled, pressed && styles.pressed]}>
                <SymbolView name="clock" size={17} tintColor={Palette.parisBlue} />
                <Text style={styles.retakeText}>Plus tard</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityHint={isFresh ? 'Remplace cette photo par une nouvelle prise' : undefined}
              disabled={saving}
              onPress={retake}
              style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}>
              <SymbolView name="camera.rotate" size={17} tintColor={Palette.parisBlue} />
              <Text style={styles.retakeText}>{isImported ? 'Choisir une autre photo' : 'Refaire la photo'}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      {celebrate && referenceImage && currentImage ? (
        <CaptureCelebration
          before={referenceImage}
          after={currentImage}
          fromYear={detail?.year ?? 1970}
          toYear={captureYear}
          place={placeTitle}
          onDone={() => setCelebrationDone(true)}
        />
      ) : celebrate ? (
        // Le temps que l'archive arrive, un fond noir plutôt qu'un écran qui saute.
        <View style={[StyleSheet.absoluteFill, styles.celebrationWait]} />
      ) : null}
    </View>
  );
}

/** Où en est la photo : en cours d'enregistrement, gardée, ou en échec avec un bouton pour réessayer. */
function SaveStatus({ saving, saved, error, simulated, inLibrary, onRetry }: {
  saving: boolean;
  saved: boolean;
  error?: string;
  simulated: boolean;
  inLibrary: boolean;
  onRetry: () => void;
}) {
  if (error && !saving) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.confirmation}>
        <SymbolView name="exclamationmark.circle.fill" size={22} tintColor={Palette.go} />
        <Text style={styles.confirmationText}>{error}</Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onRetry} style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.retry}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }
  if (saving && !saved) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.confirmation}>
        <ActivityIndicator color={Palette.parisBlue} />
        <Text style={[styles.confirmationText, styles.pending]}>Ajout à Mes photos…</Text>
      </View>
    );
  }
  if (!saved) return null;
  return (
    <Animated.View accessibilityLiveRegion="polite" entering={FadeIn.duration(220)} style={styles.confirmation}>
      <SymbolView name="checkmark.circle.fill" size={22} tintColor={Palette.lichenDeep} />
      <Text style={styles.confirmationText}>
        {simulated
          ? 'Aperçu ajouté à Mes photos. Aucune vraie photo n’a été prise.'
          : inLibrary
            ? 'Dans Mes photos et dans Photos (Récents).'
            : 'Gardée dans Mes photos.'}
      </Text>
    </Animated.View>
  );
}

const STATUS_COPY: Record<Exclude<CapturePublicationStatus, 'draft'>, string> = {
  received: 'L’Observatoire a bien reçu cette photo. La modération peut prendre plusieurs jours, puis le relevé public est actualisé : Paris GO vous préviendra dès qu’elle y apparaît. Une absence prolongée n’indique pas un refus.',
  published: 'Votre reprise est visible dans le relevé public de l’Observatoire, à côté de la photo de 1970.',
  uncertain: 'L’envoi a été tenté, mais sa confirmation n’est pas arrivée. La photo a peut-être été déposée : vérifiez auprès de l’Observatoire avant tout nouvel envoi, pour éviter un doublon.',
};

/** Le statut de la contribution, à la place du bouton « Contribuer » : jamais de second envoi par mégarde. */
function PublicationStatusCard({ status, trackable, onOpenPublic, onVerify }: {
  status: Exclude<CapturePublicationStatus, 'draft'>;
  trackable: boolean;
  onOpenPublic: () => void;
  onVerify: () => void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.statusCard, { borderColor: PUBLICATION_TONES[status].background }]}>
      <PublicationStatusPill status={status} size="regular" />
      <Text style={styles.statusText}>{STATUS_COPY[status]}</Text>
      {status === 'received' && !trackable ? (
        <Text style={styles.statusNote}>Le reçu ne comportait pas d’identifiant : Paris GO ne pourra pas signaler automatiquement sa publication.</Text>
      ) : null}
      {status === 'published' ? (
        <PrimaryButton label="Voir la fiche publique" icon="arrow.up.right" onPress={onOpenPublic} />
      ) : status === 'uncertain' ? (
        <PrimaryButton label="Vérifier le dépôt" icon="exclamationmark.circle.fill" variant="secondary" onPress={onVerify} />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.fog },
  celebrationWait: { backgroundColor: Palette.black },
  content: { paddingBottom: Spacing.six },
  comparisonPlaceholder: { backgroundColor: Palette.blueMist },
  overlay: { position: 'absolute', top: Spacing.three, left: Spacing.three, right: Spacing.three, flexDirection: 'row', justifyContent: 'space-between' },
  body: { paddingHorizontal: Spacing.four, paddingTop: Spacing.four },
  kicker: { ...Kicker, color: Palette.go },
  // Titre de l'écran : un seul niveau « display » par vue.
  title: { ...Typography.display, marginTop: Spacing.one, color: Palette.ink, fontFamily: Fonts.display, fontWeight: '800' },
  place: { ...Typography.body, marginTop: Spacing.one, color: Palette.inkSoft, fontFamily: Fonts.sans, fontWeight: '600' },
  primary: { marginTop: Spacing.four },
  notice: { marginTop: Spacing.three, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  noticeText: { ...Typography.body, flex: 1, color: Palette.ink, fontFamily: Fonts.sans },
  confirmation: { marginTop: Spacing.four, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  confirmationText: { ...Typography.body, flex: 1, color: Palette.ink, fontFamily: Fonts.sans, fontWeight: '700' },
  contribute: { marginTop: Spacing.four },
  statusCard: { marginTop: Spacing.four, padding: Spacing.three, gap: Spacing.twoHalf, borderRadius: Radius.large, borderWidth: 2, backgroundColor: Palette.white },
  statusText: { ...Typography.body, color: Palette.ink, fontFamily: Fonts.sans },
  statusNote: { ...Typography.caption, color: Palette.inkSoft, fontFamily: Fonts.sans },
  help: { ...Typography.body, marginTop: Spacing.twoHalf, color: Palette.inkSoft, fontFamily: Fonts.sans, textAlign: 'center' },
  saveError: { ...Typography.body, marginTop: Spacing.two, color: Palette.go, fontFamily: Fonts.sans, fontWeight: '700', textAlign: 'center' },
  secondaryActions: { marginTop: Spacing.two, flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
  secondaryAction: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  disabled: { opacity: 0.4 },
  pending: { color: Palette.inkSoft, fontWeight: '600' },
  retry: { ...Typography.body, color: Palette.go, fontFamily: Fonts.sans, fontWeight: '800' },
  retakeText: { ...Typography.body, color: Palette.parisBlue, fontFamily: Fonts.sans, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
