import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { buildGameData, compactImage, publicName } from '../scripts/build-game-data.mjs';
import { dailyIds, dailyPhotos, dayNumber, isDailyDate, parisDate, parisMidnight } from '../site/play/daily.mjs';

const station = (overrides = {}) => ({
  id: '143',
  kind: 'recapture-1970',
  hasRecapture: true,
  approximate: false,
  coordinate: { latitude: 48.8480731, longitude: 2.3715982 },
  address: 'Avenue Ledru-Rollin, 75012 Paris',
  referenceImage: 'https://i0.wp.com/opppp.cartes.xyz/uploads/a.jpg?ssl=1',
  recaptureImage: 'https://i0.wp.com/opppp.cartes.xyz/uploads/b.jpg?ssl=1',
  recaptureAuthor: 'Vincent Guiné',
  recaptureDevice: 'Appareil photo numérique',
  referenceMetadata: { author: 'Photographe non identifié', callNumber: '2-DP-012-1074-03', candidateNumber: '15112' },
  officialUrl: 'https://observatoire-photo.paris/map#/fiche/143',
  ...overrides,
});

test('the game keeps only exact, recaptured 1970 viewpoints', () => {
  const data = buildGameData({
    generatedAt: '2026-11-30',
    stations: [
      station(),
      station({ id: 'approx', approximate: true }),
      station({ id: 'no-recapture', hasRecapture: false }),
      station({ id: 'station-2022', kind: 'station-2022' }),
      station({ id: 'foreign-image', referenceImage: 'https://example.com/a.jpg' }),
    ],
  });
  assert.deepEqual(data.photos.map((p) => p.id), ['143']);
});

test('the game data is an allowlist of public fields', () => {
  const [photo] = buildGameData({ stations: [station()] }).photos;
  assert.deepEqual(Object.keys(photo).sort(), ['after', 'author', 'author1970', 'before', 'callNumber', 'id', 'lat', 'lon', 'place']);
  assert.equal(photo.lat, 48.84807);
  assert.equal(photo.before, 'opppp.cartes.xyz/uploads/a.jpg');
});

test('photographers are credited like in the app, never with their full name', () => {
  const [photo] = buildGameData({ stations: [station({ recaptureAuthor: 'Pierre BEAUVAL', referenceMetadata: { author: 'Champion, Pierre' } })] }).photos;
  assert.equal(photo.author, 'Pierre B.');
  assert.equal(photo.author1970, 'Pierre C.');
  assert.equal(publicName('Photographe non identifié', 'Photographe non identifié'), 'Photographe non identifié');
  assert.equal(publicName('', 'x'), 'x');
});

test('no full name reaches the published site data', async () => {
  for (const file of ['../site/play/photos.json', '../site/assets/data/vitrine.json']) {
    const data = JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
    const photos = data.photos ?? data.pairs;
    for (const p of photos) {
      for (const name of [p.author, p.author1970]) {
        // Un nom d'un seul mot reste tel quel, comme dans l'application : il n'y a rien à abréger.
        if (!name || name === 'Photographe non identifié' || !name.includes(' ')) continue;
        assert.match(name, /\S\.$/u, `${file}: « ${name} » n’est pas abrégé`);
      }
    }
  }
});

test('image paths are compacted only for the validated CDN', () => {
  assert.equal(compactImage('https://i0.wp.com/observatoire-photo.paris/x.jpg?ssl=1'), 'observatoire-photo.paris/x.jpg');
  assert.equal(compactImage('https://evil.example/x.jpg'), null);
});

test('the bundled game data is a complete and internally consistent catalog', async () => {
  const published = JSON.parse(await readFile(new URL('../site/play/photos.json', import.meta.url), 'utf8'));
  assert.equal(published.count, published.photos.length);
  assert.equal(published.count, new Set(published.photos.map(({ id }) => id)).size);
  assert.ok(published.count > 1000);
});

test('the Paris day boundary stays correct in winter and on a daylight-saving change', () => {
  assert.equal(parisDate(0, Date.parse('2026-11-30T22:59:59Z')), '2026-11-30');
  assert.equal(parisDate(0, Date.parse('2026-11-30T23:00:00Z')), '2026-12-01');
  assert.equal(parisDate(1, Date.parse('2026-03-28T23:05:00Z')), '2026-03-30');
  assert.equal(parisDate(-1, Date.parse('2026-10-25T23:05:00Z')), '2026-10-25');
  assert.equal(new Date(parisMidnight(Date.parse('2026-03-28T23:05:00Z'))).toISOString(), '2026-03-29T22:00:00.000Z');
  assert.equal(new Date(parisMidnight(Date.parse('2026-10-24T22:05:00Z'))).toISOString(), '2026-10-25T23:00:00.000Z');
  assert.equal(dayNumber('2026-11-24'), 1);
  assert.equal(isDailyDate('2026-11-31', '2026-12-01'), false);
  assert.equal(isDailyDate('2026-11-23', '2026-12-01'), false);
  assert.equal(isDailyDate('2026-12-02', '2026-12-01'), false);
  assert.equal(isDailyDate('2026-11-30', '2026-12-01'), true);
});

test('daily order survives a refreshed catalog, even if a selected photo is withdrawn', () => {
  const date = '2026-11-30';
  const originalIds = ['242', '229', '2B2', '225', '25B'];
  const catalog = new Map(originalIds.map((id) => [id, { id, before: id + '.jpg' }]));
  assert.deepEqual(dailyIds(date), originalIds);
  assert.notDeepEqual(dailyIds('2026-12-01'), originalIds);
  assert.deepEqual(dailyPhotos(date, catalog).map(({ id }) => id), originalIds);
  catalog.delete('229');
  catalog.set('new', { id: 'new', before: 'new.jpg' });
  const refreshed = dailyPhotos(date, new Map([...catalog].reverse()));
  assert.deepEqual(refreshed.map(({ id }) => id), originalIds);
  assert.deepEqual(refreshed[1], { id: '229', unavailable: true });
  assert.equal(refreshed[0].before, '242.jpg');
});

test('a saved daily round can restore the exact legacy sequence it started with', () => {
  const legacy = ['original-5', 'original-4', 'original-3', 'original-2', 'original-1'];
  const catalog = new Map(legacy.map((id) => [id, { id }]));
  assert.deepEqual(dailyPhotos('2026-11-30', catalog, legacy).map(({ id }) => id), legacy);
});
