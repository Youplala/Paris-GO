import { distanceMetres } from './daily.mjs';

export function squareContains([west, south, east, north], { lon, lat }) {
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

export function squareCenter([west, south, east, north]) {
  return { lon: (west + east) / 2, lat: (south + north) / 2 };
}

export function nearestPointInSquare(guess, [west, south, east, north]) {
  return {
    lon: Math.max(west, Math.min(east, guess.lon)),
    lat: Math.max(south, Math.min(north, guess.lat)),
  };
}

export function distanceToSquare(guess, bounds) {
  return distanceMetres(guess, nearestPointInSquare(guess, bounds));
}

export function squareFeature([west, south, east, north], kind) {
  return {
    type: 'Feature',
    properties: { kind },
    geometry: {
      type: 'Polygon',
      coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
    },
  };
}

export function missionPool(missions, arrondissement) {
  const local = missions.filter(({ arr }) => arr === arrondissement);
  return local.length ? local : missions;
}

export function photoSequence(photos, mission, rounds) {
  return mission && photos.length >= rounds - 1
    ? [...photos.slice(0, rounds - 1), mission]
    : photos.slice(0, rounds);
}
