import { dailyPool } from './daily-pool.mjs';

export const ROUNDS = 5;
const EPOCH = '2026-11-24';
const DAY = 86_400_000;
const parisFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const parisOffset = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' });

export function parisDate(offsetDays = 0, now = Date.now()) {
  const parts = Object.fromEntries(parisFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return new Date(Date.parse(`${parts.year}-${parts.month}-${parts.day}`) + offsetDays * DAY).toISOString().slice(0, 10);
}

export function dayNumber(date) {
  return (Date.parse(date) - Date.parse(EPOCH)) / DAY + 1;
}

export function isDailyDate(date, today = parisDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < EPOCH || date > today || !Number.isFinite(Date.parse(date))) return false;
  return new Date(date).toISOString().startsWith(date);
}

export function parisMidnight(now = Date.now()) {
  const tomorrow = parisDate(1, now);
  // Paris changes its UTC offset after midnight, never at midnight.
  const offset = parisOffset.formatToParts(Date.parse(tomorrow) - 3 * 3_600_000)
    .find(({ type }) => type === 'timeZoneName').value.slice(-6);
  return Date.parse(tomorrow + 'T00:00:00' + offset);
}

export function distanceMetres(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

function hash(text) {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}

export function spread(ordered, count, minSpread) {
  const picked = [];
  for (const photo of ordered) {
    if (picked.every((other) => distanceMetres(photo, other) >= minSpread)) picked.push(photo);
    if (picked.length === count) break;
  }
  return picked;
}

export function dailyIds(date) {
  const ordered = dailyPool.map(([id, lat, lon]) => ({ id, lat, lon, rank: hash(date + ':' + id) }))
    .sort((a, b) => a.rank - b.rank);
  const picks = spread(ordered, ROUNDS, 1200);
  return (picks.length === ROUNDS ? picks : ordered.slice(0, ROUNDS)).map(({ id }) => id);
}

export function dailyPhotos(date, catalog, savedIds = dailyIds(date)) {
  // Resolve only against the current catalog so a withdrawn photograph stays withdrawn.
  return savedIds.map((id) => catalog.get(id) ?? { id, unavailable: true });
}
