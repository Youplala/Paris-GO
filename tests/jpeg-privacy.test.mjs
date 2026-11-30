import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { stripJpegPrivateMetadata } from '../src/utils/jpeg-privacy.ts';
import { readJpegExif } from '../src/utils/exif.ts';

test('supprime EXIF/XMP/IPTC/commentaires sans recompresser les pixels ni retirer le profil de couleur', () => {
  const original = readFileSync(new URL('./fixtures/import-gps/parisgo-gps-48.857-2.349.jpg', import.meta.url));
  const segment = (marker, value) => Buffer.concat([Buffer.from([255, marker, 0, value.length + 2]), Buffer.from(value)]);
  const image = Buffer.concat([original.subarray(0, 2), segment(0xed, 'IPTC'), segment(0xfe, 'private comment'), segment(0xe1, 'XMP'), segment(0xe2, 'ICC_PROFILE'), original.subarray(2)]);
  assert.deepEqual(readJpegExif(image).coordinate, { latitude: 48.857, longitude: 2.349 });
  const sanitized = Buffer.from(stripJpegPrivateMetadata(image));
  assert.deepEqual(readJpegExif(sanitized), {});
  for (const value of ['Exif', 'XMP', 'IPTC', 'private comment']) assert.equal(sanitized.includes(value), false);
  assert.equal(sanitized.includes('ICC_PROFILE'), true);
  const sos = Buffer.from([255, 218]);
  assert.deepEqual(sanitized.subarray(sanitized.indexOf(sos)), image.subarray(image.indexOf(sos)));
  assert.deepEqual(stripJpegPrivateMetadata(sanitized), new Uint8Array(sanitized));
});

test('refuse un JPEG tronqué plutôt que conserver un fichier dont les métadonnées sont incertaines', () => {
  for (const bytes of [[], [1, 2, 3], [255, 216, 255, 225, 0, 255, 1, 2], [255, 216]]) {
    assert.throws(() => stripJpegPrivateMetadata(new Uint8Array(bytes)));
  }
});
