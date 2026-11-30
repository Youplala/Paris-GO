import { useCallback } from 'react';

import { useStations } from '@/providers/stations-provider';
import { sectorPlaceName } from '@/utils/place-name';

/**
 * Nomme un lieu pour l'utilisateur : un secteur de 1970 par sa rue ou son arrondissement (jamais
 * « Secteur 1043 » s'il y a mieux), un point de l'Observatoire par son nom.
 */
export function usePlaceName() {
  const { stations, findDetail } = useStations();
  return useCallback(
    (stationId: string, fallback?: string) => {
      const detail = findDetail(stationId);
      const numbered = fallback && /^\d+$/.test(fallback) ? `Secteur ${fallback}` : fallback;
      if (!detail?.coordinate || !detail.name) return numbered ?? 'Paris';
      if (detail.kind !== 'archive-1970') return detail.name;
      return sectorPlaceName(detail, stations);
    },
    [findDetail, stations],
  );
}
