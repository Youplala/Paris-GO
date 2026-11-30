import { useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Alert, AppState } from 'react-native';

import { useStations } from '@/providers/stations-provider';
import { getSavedCaptures, markCapturePublicationNotified } from '@/services/fieldbook';
import { createPublicationMonitor } from '@/services/official-publication';

/** Notification locale à l'ouverture ou au retour dans l'app, après lecture du relevé public. */
export function PublicationNotifier() {
  const router = useRouter();
  const { findDetail } = useStations();
  const monitor = useMemo(() => createPublicationMonitor({
    list: getSavedCaptures,
    markNotified: markCapturePublicationNotified,
    notify: (captures) => {
      const single = captures.length === 1;
      Alert.alert(
        single ? 'Votre photo est publiée !' : 'Vos photos sont publiées !',
        single
          ? 'Votre contribution est désormais visible dans le relevé public de l’Observatoire.'
          : `${captures.length} de vos contributions sont désormais visibles dans le relevé public de l’Observatoire.`,
        [
          { text: 'Plus tard', style: 'cancel' },
          { text: single ? 'Voir ma photo' : 'Voir mes photos', onPress: () => {
            if (single && captures[0].officialSubmissionId) {
              router.push({ pathname: '/station/[id]', params: { id: captures[0].officialSubmissionId } });
            } else router.navigate({ pathname: '/photos', params: { status: 'published' } });
          } },
        ],
      );
    },
  }), [router]);

  useEffect(() => {
    const check = () => {
      if (AppState.currentState === 'active') void monitor.check(findDetail).catch(() => undefined);
    };
    check();
    const subscription = AppState.addEventListener('change', check);
    return () => subscription.remove();
  }, [findDetail, monitor]);
  return null;
}
