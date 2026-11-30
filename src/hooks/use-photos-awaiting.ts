import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useStations } from '@/providers/stations-provider';
import { getSavedCaptures, onCapturesChanged, type SavedCapture } from '@/services/fieldbook';
import { countAwaitingAction, photosAwaitingAction } from '@/services/official-publication';

/**
 * Les photos qui attendent un geste (à contribuer, dépôt à vérifier), pour la pastille de
 * l'onglet « Mes photos » et le rappel de l'accueil. Relu à chaque changement de photo et au
 * retour dans l'app ; le relevé public, lui, fait passer les dépôts reçus à « Publiée ».
 * Les aperçus de démo n'ont pas de statut et ne comptent jamais ; une photo à contribuer n'est
 * rappelée que pendant une semaine.
 */
export function usePhotosAwaitingAction() {
  const { findDetail } = useStations();
  const [captures, setCaptures] = useState<SavedCapture[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      void getSavedCaptures()
        .then((next) => {
          if (active) setCaptures(next);
        })
        .catch(() => undefined);
    };
    load();
    const unsubscribe = onCapturesChanged(load);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => {
      active = false;
      unsubscribe();
      subscription.remove();
    };
  }, []);

  return useMemo(() => {
    const counts = countAwaitingAction(captures, findDetail);
    return { counts, total: photosAwaitingAction(counts) };
  }, [captures, findDetail]);
}
