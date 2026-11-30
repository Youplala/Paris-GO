import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readImageExif } from '../src/utils/exif.ts';

const expected = { latitude: 48.857, longitude: 2.349 };
// Images unies synthétiques générées par ImageIO, GPS et date vérifiés avec ImageIO.
for (const format of ['jpg', 'heic', 'png']) {
  test(`lit l’original ${format} avant réencodage, y compris depuis Fichiers`, () => {
    const bytes = readFileSync(new URL(`./fixtures/import-gps/parisgo-gps-48.857-2.349.${format}`, import.meta.url));
    const result = readImageExif({ size: bytes.length, read: (at, size) => bytes.subarray(at, at + size) });
    assert.ok(Math.abs(result.coordinate?.latitude - expected.latitude) < 1e-8);
    assert.ok(Math.abs(result.coordinate?.longitude - expected.longitude) < 1e-8);
    assert.equal(result.takenAt, new Date(2024, 4, 12, 14, 3, 22).toISOString());
    assert.deepEqual(readImageExif({ size: 30, read: (at, size) => bytes.subarray(at, Math.min(30, at + size)) }), {});
  });
}

const be = (value, size = 4) => Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** (size - 1 - i)) & 255);
const ascii = value => Array.from(value, c => c.charCodeAt(0));
const box = (name, data) => [...be(data.length + 8), ...ascii(name), ...data];
const fixture = readFileSync(new URL('./fixtures/import-gps/parisgo-gps-48.857-2.349.jpg', import.meta.url));
const exifAt = fixture.indexOf(Buffer.from('Exif\0\0'));
const exifLength = fixture.readUInt16BE(exifAt - 2) - 8;
const tiff = [...fixture.subarray(exifAt + 6, exifAt + 6 + exifLength)];

const read = bytes => readImageExif({ size: bytes.length, read: (at, length) => bytes.subarray(at, at + length) });
const infe = (id, type) => box('infe', [2, 0, 0, 0, ...be(id, 2), 0, 0, ...ascii(type), 0]);

test('HEIC ImageIO à deux images : le seul EXIF secondaire ne localise pas le primaire sans GPS', () => {
  // ImageIO : index 0 / pitm=1 sans GPS ; index 1 avec GPS ; cdsc Exif 3 → image 2.
  const bytes = readFileSync(new URL('./fixtures/import-gps/secondary-gps.heic', import.meta.url));
  assert.deepEqual(read(bytes), {});
});

function heif({ images = [1], primary = 1, exifs = [7], relations = [] } = {}) {
  const data = [...be(0), ...tiff];
  const ftyp = box('ftyp', ascii('heic0000heic'));
  const info = box('iinf', [0, 0, 0, 0, ...be(images.length + exifs.length, 2), ...images.flatMap(id => infe(id, 'hvc1')), ...exifs.flatMap(id => infe(id, 'Exif'))]);
  const location = offset => box('iloc', [0, 0, 0, 0, 0x44, 0, ...be(exifs.length, 2),
    ...exifs.flatMap(id => [...be(id, 2), 0, 0, ...be(1, 2), ...be(offset), ...be(data.length)])]);
  const refs = relations.length ? box('iref', [0, 0, 0, 0, ...relations.flatMap(([from, to]) =>
    box('cdsc', [...be(from, 2), ...be(to.length, 2), ...to.flatMap(id => be(id, 2))]))]) : [];
  const pitm = primary == null ? [] : box('pitm', [0, 0, 0, 0, ...be(primary, 2)]);
  const meta = offset => box('meta', [0, 0, 0, 0, ...pitm, ...info, ...refs, ...location(offset)]);
  return new Uint8Array([...ftyp, ...meta(ftyp.length + meta(0).length + 8), ...box('mdat', data)]);
}

test('HEIF : le cdsc doit désigner uniquement le primaire, même avec un seul EXIF', () => {
  assert.deepEqual(read(heif({ relations: [[7, [1]]] })).coordinate, expected);
  assert.deepEqual(read(heif({ images: [1, 2], relations: [[7, [2]]] })), {});
  assert.deepEqual(read(heif({ images: [1, 2], relations: [[7, [1, 2]]] })), {});
  assert.deepEqual(read(heif({ images: [1, 2], relations: [[7, [1]], [7, [2]]] })), {});
  assert.deepEqual(read(heif({ images: [1, 2], exifs: [7, 8], relations: [[7, [1]], [8, [2]]] })).coordinate, expected);
  assert.deepEqual(read(heif({ exifs: [7, 8], relations: [[7, [1]], [8, [1]]] })), {});
  assert.deepEqual(read(heif({ primary: null, relations: [[7, [1]]] })), {});
});

test('HEIF sans cdsc : repli limité à une seule image et un seul EXIF, sans primaire contradictoire', () => {
  assert.deepEqual(read(heif()).coordinate, expected);
  assert.deepEqual(read(heif({ primary: null })).coordinate, expected);
  assert.deepEqual(read(heif({ images: [1, 2] })), {});
  assert.deepEqual(read(heif({ primary: 2 })), {});
  assert.deepEqual(read(heif({ exifs: [7, 8] })), {});
});

test('saute de gros blocs de pixels/profils avant les métadonnées sans les lire', () => {
  const app2 = [255, 226, 255, 255, ...new Uint8Array(65533)];
  const jpeg = new Uint8Array([255, 216, ...app2, ...app2, ...app2, ...app2, ...fixture.subarray(2)]);
  let total = 0;
  const result = readImageExif({ size: jpeg.length, read: (at, length) => {
    total += length;
    return jpeg.subarray(at, at + length);
  } });
  assert.deepEqual(result.coordinate, expected);
  assert.ok(total < 1024);
});

test('HEIF : lit les extents fichier/idat et refuse les références externes', () => {
  const data = [...be(0), ...tiff];
  const ftyp = box('ftyp', ascii('heic0000heic'));
  const info = box('iinf', [0, 0, 0, 0, ...be(2, 2), ...infe(1, 'hvc1'), ...infe(7, 'Exif')]);
  for (const method of [0, 1]) {
    for (const reference of [0, 1]) {
      // Deux extents contigus : la métadonnée n'est pas supposée être un seul bloc.
      const location = offset => box('iloc', [1, 0, 0, 0, 0x44, 0, ...be(1, 2), ...be(7, 2), ...be(method, 2), ...be(reference, 2), ...be(2, 2), ...be(offset), ...be(10), ...be(offset + 10), ...be(data.length - 10)]);
      const emptyMeta = box('meta', [0, 0, 0, 0, ...info, ...location(0)]);
      const meta = box('meta', [0, 0, 0, 0, ...info, ...location(ftyp.length + emptyMeta.length + 8)]);
      const bytes = new Uint8Array(method === 0
        ? [...ftyp, ...meta, ...box('mdat', data)]
        : [...ftyp, ...box('meta', [0, 0, 0, 0, ...info, ...location(0), ...box('idat', data)])]);
      const result = readImageExif({ size: bytes.length, read: (at, length) => bytes.subarray(at, at + length) });
      assert.deepEqual(result.coordinate, reference === 0 ? expected : undefined);
    }
  }
});
