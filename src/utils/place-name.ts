import type { Coordinate } from '@/types/station';
import { distanceInMeters } from '@/utils/distance';

/** Repère porteur d'un arrondissement : une reprise publiée ou une photo de 2022. */
/** Les points de l'Observatoire portent leur adresse en nom (« Avenue Ledru-Rollin, 75012 Paris »). */
type LocatedPlace = { coordinate: Coordinate; arrondissement?: string; address?: string; name?: string };

/**
 * « 4e arrondissement » pour un code postal parisien. Le relevé contient aussi des codes qui ne
 * sont pas des arrondissements (75000, 75070, 75912…) : sans ce filtre, on affichait
 * « 0e arrondissement ». 75116 est le second code du 16e.
 */
export function arrondissementLabel(code: string | undefined) {
  if (code === '75116') return '16e arrondissement';
  if (!code || !/^750(0[1-9]|1\d|20)$/.test(code)) return undefined;
  const number = Number(code.slice(3));
  return number === 1 ? '1er arrondissement' : `${number}e arrondissement`;
}

/**
 * Un carré du concours de 1970 n'a pas d'arrondissement propre dans le relevé : « Secteur 237 »
 * ne veut rien dire pour l'utilisateur. On reprend celui du repère localisé le plus proche —
 * une reprise publiée ou une photo de 2022 — puisque les arrondissements font plusieurs
 * centaines de mètres de large, largement plus qu'un carré de 250 m.
 */
export function nearestArrondissement(coordinate: Coordinate, located: LocatedPlace[]) {
  let nearest: string | undefined;
  let bestDistance = Infinity;
  for (const candidate of located) {
    if (!arrondissementLabel(candidate.arrondissement)) continue;
    const distance = distanceInMeters(coordinate, candidate.coordinate);
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = candidate.arrondissement;
    }
  }
  return nearest;
}

/** Nom présentable d'un carré : son arrondissement plutôt que son numéro de secteur interne. */
export function cellPlaceName(
  cell: { center: Coordinate; name: string },
  located: LocatedPlace[],
) {
  return arrondissementLabel(nearestArrondissement(cell.center, located)) ?? `Secteur ${cell.name}`;
}

/** « rue Pierre Lescot » → « Rue Pierre Lescot ». */
function capitalize(value: string) {
  return value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1);
}

/** « 84 rue de l'Hôtel-de-Ville, 75004 Paris » → « rue de l'hotel-de-ville » : comparable d'une source à l'autre. */
export function streetKey(value: string) {
  return value
    .split(',')[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^\s*\d+\s*(bis|ter)?\s+/, '')
    .replace(/[’']/g, "'")
    .trim();
}

/** Au-delà, une rue n'appartient plus au carré de 250 m : c'est un autre quartier. */
const STREET_CHECK_RADIUS_METERS = 500;

/**
 * La rue la plus citée par les notices d'un secteur, à condition qu'elle passe bien par là. Une
 * notice décrit le dossier entier du photographe (le secteur de Notre-Dame cite le pont du
 * Carrousel, à plus d'un kilomètre) : on ne retient qu'une rue où l'Observatoire a publié une
 * photo à moins de 500 m. Sinon, pas de rue.
 */
export function sectorStreet(
  metadata: readonly ({ locations?: string[] } | undefined)[] | undefined,
  center?: Coordinate,
  located: readonly LocatedPlace[] = [],
) {
  const counts = new Map<string, { label: string; count: number }>();
  for (const entry of metadata ?? []) {
    for (const raw of entry?.locations ?? []) {
      const label = raw.trim();
      if (!label) continue;
      const key = streetKey(label);
      const current = counts.get(key);
      counts.set(key, { label: current?.label ?? label, count: (current?.count ?? 0) + 1 });
    }
  }
  if (!center || counts.size === 0) return undefined;
  const nearby = new Set(
    located
      .filter((place) => distanceInMeters(center, place.coordinate) < STREET_CHECK_RADIUS_METERS)
      .map((place) => streetKey(place.address ?? place.name ?? ''))
      .filter(Boolean),
  );
  const best = [...counts]
    .filter(([key]) => nearby.has(key))
    .sort((left, right) => right[1].count - left[1].count)[0];
  return best ? capitalize(best[1].label) : undefined;
}

/**
 * Le nom d'un secteur de 1970 tel qu'on le montre : une rue vérifiée sur place, sinon son
 * arrondissement, et seulement en dernier recours « Secteur 1043 ».
 */
export function sectorPlaceName(
  sector: {
    name: string;
    coordinate: Coordinate;
    archiveMetadata?: readonly ({ locations?: string[] } | undefined)[];
  },
  located: LocatedPlace[],
) {
  return (
    sectorStreet(sector.archiveMetadata, sector.coordinate, located) ??
    arrondissementLabel(nearestArrondissement(sector.coordinate, located)) ??
    `Secteur ${sector.name}`
  );
}
