import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOfficialLocationScript, officialSubmissionCoordinate } from '../src/services/official-location.ts';

test('le Carnet utilise le GPS de la photo, jamais la position actuelle après déplacement', () => {
  const saved = { latitude: 48.85, longitude: 2.35 };
  const current = { latitude: 45, longitude: 1 };
  assert.equal(officialSubmissionCoordinate({ saved, current, resumed: true }), saved);
  assert.equal(officialSubmissionCoordinate({ current, resumed: true }), undefined);
});

test('un import sans GPS demande un repère manuel, même si le téléphone ou l’archive ont un point', () => {
  const current = { latitude: 48.85, longitude: 2.35 };
  const station = { latitude: 48.8481, longitude: 2.3716 };
  for (const resumed of [false, true]) {
    assert.equal(officialSubmissionCoordinate({ imported: true, current, station, resumed, area: [2, 48, 3, 49] }), undefined);
  }
});

test('le GPS remplit aussi le repère officiel ; une réinjection ne répète pas le géocodage', () => {
  const coordinate = { latitude: 48.856614, longitude: 2.352222 };
  const lat = { value: String(coordinate.latitude) };
  const lng = { value: String(coordinate.longitude) };
  let created = 0;
  let accepted = 0;
  let reverseGeocoded;
  let center;
  const document = { querySelector: selector => ({
    '#input-latitude': lat, '#input-longitude': lng,
    '.leaflet-control-draggable-marker': { click() { created++; reverseGeocoded(); } },
    '#choose-address-btn': { click() { accepted++; } },
  })[selector] };
  const window = {
    clearTimeout() {},
    map: { eachLayer() {}, setView(value) { center = value; } },
    jQuery: () => ({ off() {}, one(_event, callback) { reverseGeocoded = callback; } }),
  };
  const run = () => Function('window', 'document', buildOfficialLocationScript(coordinate))(window, document);
  run(); run();
  assert.deepEqual(center, [coordinate.latitude, coordinate.longitude]);
  assert.equal(created, 1);
  assert.equal(accepted, 1);
  // Une nouvelle charge utile ne reprend pas possession d'un repère déplacé à la main.
  lat.value = '48.88';
  Function('window', 'document', buildOfficialLocationScript({ ...coordinate, latitude: 48.87 }))(window, document);
  assert.equal(lat.value, '48.88');
  assert.equal(created, 1);
});

test('une réponse tardive de géocodage ne valide pas un point déplacé entretemps', () => {
  let callback;
  let accepted = false;
  const lat = { value: '48.85' };
  const document = { querySelector: selector => ({
    '#input-latitude': lat, '#input-longitude': { value: '2.35' },
    '.leaflet-control-draggable-marker': { click() {} },
    '#choose-address-btn': { click() { accepted = true; } },
  })[selector] };
  const window = { clearTimeout() {}, map: { eachLayer() {}, setView() {} },
    jQuery: () => ({ off() {}, one(_event, fn) { callback = fn; } }) };
  Function('window', 'document', buildOfficialLocationScript({ latitude: 48.85, longitude: 2.35 }))(window, document);
  lat.value = '48.86';
  callback();
  assert.equal(accepted, false);
});

test('photo sans position : le point exact de la reprise, sinon le téléphone s’il est dans le carré', () => {
  const area = [2.34, 48.85, 2.36, 48.86];
  const inside = { latitude: 48.855, longitude: 2.35 };
  const outside = { latitude: 48.9, longitude: 2.4 };
  const station = { latitude: 48.8481, longitude: 2.3716 };
  assert.equal(officialSubmissionCoordinate({ current: inside, station, resumed: true, area }), station);
  assert.equal(officialSubmissionCoordinate({ current: inside, resumed: true, area }), inside);
  assert.equal(officialSubmissionCoordinate({ current: outside, resumed: true, area }), undefined);
  // La position gardée avec la photo (viseur ou GPS de la photo) gagne toujours.
  const saved = { latitude: 48.851, longitude: 2.351 };
  assert.equal(officialSubmissionCoordinate({ saved, current: inside, station, resumed: true, area }), saved);
});
