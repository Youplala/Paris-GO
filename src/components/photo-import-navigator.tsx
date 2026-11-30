import * as Haptics from 'expo-haptics';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { usePhotoImportSession } from '@/hooks/use-photo-import-session';
import { useStations } from '@/providers/stations-provider';
import { authorizeOfficialCapture } from '@/services/official-capture-authority';
import { photoImportSession } from '@/services/photo-import-session';

/** Attend le navigateur monté : aucun push pendant la restauration initiale d'Expo Router. */
export function PhotoImportNavigator() {
  const router = useRouter();
  const navigation = useRootNavigationState();
  const state = usePhotoImportSession();
  const { findDetail } = useStations();

  useEffect(() => { void photoImportSession.initialize(); }, []);

  useEffect(() => {
    if (!navigation?.key) return;
    const event = photoImportSession.takeNavigation();
    if (!event) return;
    const { stationId, frameIndex, source } = event.intent;
    // L'intention stockée n'accorde aucun droit à un fichier et ne crée aucune mission.
    if (!findDetail(stationId)) {
      void photoImportSession.dismissRecovery();
      router.replace('/');
      return;
    }
    if (event.phase !== 'ready') {
      router.replace({
        pathname: '/align/[id]',
        params: { id: stationId, frame: String(frameIndex), importStatus: event.phase, importSource: source },
      });
      return;
    }
    const { photo, context } = event;
    // Seul le résultat vivant du sélecteur, ré-encodé par le pipeline normal, est autorisé.
    authorizeOfficialCapture(stationId, photo.uri);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push({
      pathname: '/capture-review',
      params: {
        id: stationId, frame: String(frameIndex), referenceUri: context.referenceUri ?? '',
        uri: photo.uri, simulated: '0', imported: '1', takenAt: photo.takenAt ?? '',
        latitude: photo.coordinate ? String(photo.coordinate.latitude) : '',
        longitude: photo.coordinate ? String(photo.coordinate.longitude) : '',
        locationPrecision: photo.coordinate ? 'precise' : '',
      },
    });
  }, [findDetail, navigation?.key, router, state]);

  return null;
}
