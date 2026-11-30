import assert from 'node:assert/strict';
import test from 'node:test';

import { exifCoordinate, exifDateToIso, readJpegExif } from '../src/utils/exif.ts';

/** Un JPEG minimal (big-endian) avec DateTimeOriginal et GPS 48°51'25.2" N, 2°20'56.4" E. */
function jpegWithExif({ latRef = 'N', lonRef = 'E' } = {}) {
  const tiff = [];
  const u16 = (v) => tiff.push((v >> 8) & 255, v & 255);
  const u32 = (v) => tiff.push((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
    // En-tête TIFF
  tiff.push(0x4d, 0x4d); u16(42); u32(8);
  // IFD0 à 8 : 2 entrées (ExifIFD, GPS)
  u16(2);
  u16(0x8769); u16(4); u32(1); u32(38);
  u16(0x8825); u16(4); u32(1); u32(80);
  u32(0);
  // IFD Exif à 38 : DateTimeOriginal (ASCII, 20 octets à 56)
  while (tiff.length < 38) tiff.push(0);
  u16(1); u16(0x9003); u16(2); u32(20); u32(56); u32(0);
  while (tiff.length < 56) tiff.push(0);
  [...'2024:05:12 14:03:22\0'].forEach((c) => tiff.push(c.charCodeAt(0)));
  // IFD GPS à 80 : 4 entrées, rationnels à 136 et 160
  while (tiff.length < 80) tiff.push(0);
  u16(4);
  u16(1); u16(2); u32(2); tiff.push(latRef.charCodeAt(0), 0, 0, 0);
  u16(2); u16(5); u32(3); u32(136);
  u16(3); u16(2); u32(2); tiff.push(lonRef.charCodeAt(0), 0, 0, 0);
  u16(4); u16(5); u32(3); u32(160);
  u32(0);
  while (tiff.length < 136) tiff.push(0);
  for (const [n, d] of [[48, 1], [51, 1], [252, 10]]) { u32(n); u32(d); }
  for (const [n, d] of [[2, 1], [20, 1], [564, 10]]) { u32(n); u32(d); }
  const app1 = [...'Exif'].map((c) => c.charCodeAt(0)).concat([0, 0], tiff);
  const length = app1.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...app1, 0xff, 0xda, 0, 2]);
}

test('lit la date et le GPS dans l’en-tête EXIF d’un JPEG', () => {
  const { takenAt, coordinate } = readJpegExif(jpegWithExif());
  assert.equal(takenAt, exifDateToIso('2024:05:12 14:03:22'));
  assert.ok(Math.abs(coordinate.latitude - 48.857) < 1e-6);
  assert.ok(Math.abs(coordinate.longitude - 2.349) < 1e-6);
});

test('applique les hémisphères sud et ouest', () => {
  const { coordinate } = readJpegExif(jpegWithExif({ latRef: 'S', lonRef: 'W' }));
  assert.ok(coordinate.latitude < 0 && coordinate.longitude < 0);
});

test('un fichier sans EXIF ou abîmé ne donne rien, sans erreur', () => {
  assert.deepEqual(readJpegExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2])), {});
  assert.deepEqual(readJpegExif(new Uint8Array([1, 2, 3])), {});
  assert.deepEqual(readJpegExif(jpegWithExif().slice(0, 40)), {});
});

test('comprend l’EXIF du sélecteur iOS (positif + référence) et Android (signé)', () => {
  assert.deepEqual(exifCoordinate({ GPSLatitude: 48.857, GPSLatitudeRef: 'N', GPSLongitude: 2.349, GPSLongitudeRef: 'E' }), { latitude: 48.857, longitude: 2.349 });
  assert.deepEqual(exifCoordinate({ GPSLatitude: 33.9, GPSLatitudeRef: 'S', GPSLongitude: 151.2, GPSLongitudeRef: 'E' }), { latitude: -33.9, longitude: 151.2 });
  assert.deepEqual(exifCoordinate({ GPSLatitude: 40.7, GPSLongitude: -74 }), { latitude: 40.7, longitude: -74 });
  assert.deepEqual(exifCoordinate({ GPSLatitude: 40.7, GPSLatitudeRef: 'N', GPSLongitude: -74, GPSLongitudeRef: 'W' }), { latitude: 40.7, longitude: -74 });
  assert.equal(exifCoordinate({ GPSLatitude: 0, GPSLongitude: 0 }), undefined);
  assert.equal(exifCoordinate({ GPSLatitude: 120, GPSLongitude: 2 }), undefined);
  assert.equal(exifCoordinate({}), undefined);
});

test('ne convertit pas des métadonnées incomplètes, impossibles ou non finies en GPS', () => {
  for (const latitude of [NaN, Infinity, 'NaN', '48/0,1/1,2/1', [48, 51], [48, 61, 0]]) {
    assert.equal(exifCoordinate({ GPSLatitude: latitude, GPSLongitude: 2.35 }), undefined);
  }
  assert.deepEqual(exifCoordinate({ GPSLatitude: 0, GPSLongitude: -74 }), { latitude: 0, longitude: -74 });
  assert.deepEqual(exifCoordinate({ GPSLatitude: [33, 54, 0], GPSLatitudeRef: 'S', GPSLongitude: [151, 12, 0], GPSLongitudeRef: 'W' }), { latitude: -33.9, longitude: -151.2 });
  for (let length = 0; length < jpegWithExif().length - 4; length++) {
    assert.equal(readJpegExif(jpegWithExif().subarray(0, length)).coordinate, undefined);
  }
  assert.equal(exifDateToIso('2024:02:31 14:03:22'), undefined);
  assert.equal(exifDateToIso('2024:05:12 24:03:22'), undefined);
});
