import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { buildMissions } from '../scripts/build-game-data.mjs';
import { distanceToSquare, missionPool, nearestPointInSquare, photoSequence, squareCenter, squareContains, squareFeature } from '../site/play/mission.mjs';

const bounds = [2.32272, 48.865748, 2.326157, 48.868016];
const ark = '/ark:/73873/FRCGMNOV-751045102-LAC/A1458102/v0003';
const seed = { squareId: 'uZ', arr: 1, ark, image: '/in/dz/thumb/512/c55/838/1fe/Photo_003.jpg' };
const square = { id: 'uZ', name: '480', bounds, recaptureCount: 0, refs: [[0, 'A1458102', [2, 3], 0]] };
const archive = {
  urlTemplate: 'https://bibliotheques-specialisees.paris.fr/ark:/73873/{fonds}/{document}/v{view}',
  viewPadding: 4,
  fonds: ['FRCGMNOV-751045102-LAC'],
  metadata: [{ author: 'Henri Martin', callNumber: '2-DP-012-0480-01' }],
};

test('a mission links a checked archive frame to its official square without exposing a precise position', () => {
  const [mission] = buildMissions({ archive, squares: [square] }, [seed]);
  assert.deepEqual(mission, {
    id: 'mission-uZ-A1458102-v0003',
    squareId: 'uZ',
    squareName: '480',
    frame: 1,
    arr: 1,
    bounds,
    before: 'bibliotheques-specialisees.paris.fr' + seed.image,
    source: 'https://bibliotheques-specialisees.paris.fr' + ark,
    author1970: 'Henri M.',
    callNumber: '2-DP-012-0480-01',
  });
});

test('missions exclude already covered or approximate squares, unmatched frames and unapproved images', () => {
  for (const candidate of [{ ...square, recaptureCount: 1 }, { ...square, approximateBounds: true }, { ...square, refs: [] }]) {
    assert.deepEqual(buildMissions({ archive, squares: [candidate] }, [seed]), []);
  }
  for (const candidate of [{ ...seed, image: '/in/dz/thumb/512/../image.jpg' }, { ...seed, image: 'https://other.example/photo.jpg' }, { ...seed, ark: ark.replace('v0003', 'v0004') }]) {
    assert.deepEqual(buildMissions({ archive, squares: [square] }, [candidate]), []);
  }
});

test('every point in the target square scores the same and a miss is measured from the edge', () => {
  const center = squareCenter(bounds);
  assert.equal(distanceToSquare(center, bounds), 0);
  assert.equal(distanceToSquare({ lon: bounds[0], lat: bounds[1] }, bounds), 0);
  assert.ok(squareContains(bounds, center));
  const outside = { lon: bounds[2] + 0.0001, lat: center.lat };
  assert.equal(squareContains(bounds, outside), false);
  assert.deepEqual(nearestPointInSquare(outside, bounds), { lon: bounds[2], lat: center.lat });
  assert.ok(distanceToSquare(outside, bounds) < distanceToSquare({ lon: outside.lon + 0.001, lat: center.lat }, bounds));
  const [ring] = squareFeature(bounds, 'answer').geometry.coordinates;
  assert.deepEqual(ring[0], ring.at(-1));
});

test('a new free game replaces only the fifth photo when a field mission is available', () => {
  const photos = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const mission = { id: 'mission-fixture' };
  assert.deepEqual(photoSequence(photos, mission, 5), [...photos.slice(0, 4), mission]);
  assert.deepEqual(photoSequence(photos, null, 5), photos);
  assert.deepEqual(photos.map(({ id }) => id), [1, 2, 3, 4, 5]);
});

test('a district without a checked archive still gets a last-round mission elsewhere in Paris', () => {
  const missions = [{ id: 'mission-1', arr: 1 }, { id: 'mission-3', arr: 3 }];
  assert.deepEqual(missionPool(missions, 1), [missions[0]]);
  assert.deepEqual(missionPool(missions, 2), missions);
  assert.deepEqual(missionPool(missions, null), missions);
});

test('published missions use selectable squares and remain separate from the exact daily catalogue', async () => {
  const data = JSON.parse(await readFile(new URL('../site/play/photos.json', import.meta.url), 'utf8'));
  assert.ok(data.missions.length >= 20);
  assert.equal(new Set(data.missions.map(({ id }) => id)).size, data.missions.length);
  const official = new Set(data.grid.map((b) => b.join(',')));
  const exact = new Set(data.photos.map(({ id }) => id));
  for (const mission of data.missions) {
    assert.ok(official.has(mission.bounds.join(',')));
    assert.ok(!exact.has(mission.id));
    assert.match(mission.before, /^bibliotheques-specialisees\.paris\.fr\/in\/dz\/thumb\//);
  }
});
