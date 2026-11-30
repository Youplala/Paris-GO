import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFieldbookStore,
  FIELD_BOOK_KEY,
} from '../src/services/fieldbook-store.ts';
import { getFieldbookViewState } from '../src/services/fieldbook-view-state.ts';

function setup(initial = null) {
  let value = initial;
  const existing = new Set(['file:///cache/legacy.jpg']);
  const removed = [];
  const copied = [];
  const storage = {
    async getItem(key) {
      assert.equal(key, FIELD_BOOK_KEY);
      return value;
    },
    async setItem(key, next) {
      assert.equal(key, FIELD_BOOK_KEY);
      value = next;
    },
  };
  const files = {
    async copyToDocuments(source, id) {
      copied.push(source);
      const uri = `file:///documents/reprise-captures/${id}.jpg`;
      existing.add(uri);
      return uri;
    },
    async exists(uri) {
      return existing.has(uri);
    },
    isManaged(uri) {
      return uri.startsWith('file:///documents/reprise-captures/');
    },
    async remove(uri) {
      removed.push(uri);
      existing.delete(uri);
    },
  };
  const store = createFieldbookStore({
    storage,
    files,
    now: () => new Date('2026-08-11T17:00:00.000Z'),
  });
  return { copied, files, storage, getValue: () => value, removed, store };
}

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const turn = () => new Promise(resolve => setImmediate(resolve));

test('deux sauvegardes concurrentes au même instant gardent des identifiants et fichiers distincts', async () => {
  const { store } = setup();
  const [first, second] = await Promise.all(['one', 'two'].map(name => store.save({
    stationId: 'same', frameIndex: 0, imageUri: `file:///cache/${name}.jpg`, simulated: false,
  })));
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.imageUri, second.imageUri);
  assert.equal((await store.list()).length, 2);
});

test('save concurrent conserve le reçu exact et la notification d’une autre photo', async () => {
  const { store, files } = setup();
  const existing = await store.save({ stationId: 'existing', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  await store.update(existing.id, { officialSubmission: 'uncertain' });
  const copy = files.copyToDocuments, entered = deferred(), release = deferred();
  files.copyToDocuments = async (...args) => { entered.resolve(); await release.promise; return copy(...args); };
  const saving = store.save({ stationId: 'new', frameIndex: 0, imageUri: 'file:///cache/new.jpg', simulated: false });
  await entered.promise;
  const receipt = store.update(existing.id, { officialSubmission: 'confirmed', officialSubmissionId: 'public-123' });
  const notified = store.update(existing.id, { officialPublicationNotified: true }, 'public-123');
  await turn();
  release.resolve();
  await Promise.all([saving, receipt, notified]);
  const rows = await store.list();
  assert.equal(rows.length, 2);
  const restored = rows.find(row => row.id === existing.id);
  assert.equal(restored.officialSubmission, 'confirmed');
  assert.equal(restored.officialSubmissionId, 'public-123');
  assert.equal(restored.officialPublicationNotified, true);
});

test('save concurrent ne réintroduit pas une carte supprimée dans le JSON persistant', async () => {
  const { store, files, getValue } = setup();
  const existing = await store.save({ stationId: 'existing', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  const copy = files.copyToDocuments, entered = deferred(), release = deferred();
  files.copyToDocuments = async (...args) => { entered.resolve(); await release.promise; return copy(...args); };
  const saving = store.save({ stationId: 'new', frameIndex: 0, imageUri: 'file:///cache/new.jpg', simulated: false });
  await entered.promise;
  const removing = store.remove(existing.id);
  await turn();
  release.resolve();
  await Promise.all([saving, removing]);
  assert.equal(JSON.parse(getValue()).some(row => row.id === existing.id), false);
  assert.equal((await store.list()).length, 1);
});

test('une suppression échouée restaure la carte avant la notification concurrente', async () => {
  const { store, files } = setup();
  const existing = await store.save({ stationId: 'existing', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  await store.update(existing.id, { officialSubmission: 'confirmed', officialSubmissionId: 'public-123' });
  const entered = deferred(), release = deferred();
  files.remove = async () => { entered.resolve(); await release.promise; throw new Error('disk-error'); };
  const removing = store.remove(existing.id);
  const failed = assert.rejects(removing, /disk-error/);
  await entered.promise;
  const notified = store.update(existing.id, { officialPublicationNotified: true }, 'public-123');
  await turn();
  release.resolve();
  await failed;
  assert.equal(Boolean(await notified), true);
  const [restored] = await store.list();
  assert.equal(restored.officialPublicationNotified, true);
  assert.equal(restored.officialSubmissionId, 'public-123');
});

test('la migration list et une sauvegarde concurrente gardent les deux cartes sans recopier la migration', async () => {
  const { store, files, copied } = setup(JSON.stringify([{
    id: 'legacy', stationId: 'legacy', frame: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false,
    createdAt: '2024-05-12T12:03:22.000Z',
  }]));
  const copy = files.copyToDocuments, entered = deferred(), release = deferred();
  let first = true;
  files.copyToDocuments = async (...args) => {
    if (first) { first = false; entered.resolve(); await release.promise; }
    return copy(...args);
  };
  const listing = store.list();
  await entered.promise;
  const saving = store.save({ stationId: 'new', frameIndex: 0, imageUri: 'file:///cache/new.jpg', simulated: false });
  await turn();
  release.resolve();
  await Promise.all([listing, saving]);
  assert.equal((await store.list()).length, 2);
  assert.equal(copied.filter(uri => uri === 'file:///cache/legacy.jpg').length, 1);
});

test('le nettoyage list ne peut pas écraser un reçu concurrent avec son ancien instantané', async () => {
  const capture = { schemaVersion: 2, id: 'existing', stationId: 'existing', frameIndex: 0, simulated: false,
    imageUri: 'file:///cache/legacy.jpg', officialSubmission: 'uncertain', createdAt: '2024-05-12T12:03:22.000Z' };
  const { store, storage } = setup(JSON.stringify([capture, { ...capture, id: 'missing', imageUri: 'file:///missing.jpg' }]));
  const write = storage.setItem, entered = deferred(), release = deferred();
  let first = true;
  storage.setItem = async (...args) => {
    if (first) { first = false; entered.resolve(); await release.promise; }
    return write(...args);
  };
  const listing = store.list();
  await entered.promise;
  const receipt = store.update(capture.id, { officialSubmission: 'confirmed', officialSubmissionId: 'public-123' });
  await turn();
  release.resolve();
  await Promise.all([listing, receipt]);
  const rows = await store.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].officialSubmissionId, 'public-123');
});

test('une sauvegarde échouée nettoie sa copie et ne bloque pas les mutations suivantes', async () => {
  const { store, files, storage, removed } = setup();
  const existing = await store.save({ stationId: 'existing', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  const write = storage.setItem;
  storage.setItem = async (key, value) => {
    if (JSON.parse(value).some(row => row.stationId === 'fail')) throw new Error('write-failed');
    return write(key, value);
  };
  const failing = store.save({ stationId: 'fail', frameIndex: 0, imageUri: 'file:///cache/new.jpg', simulated: false });
  const rejected = assert.rejects(failing, /write-failed/);
  const receipt = store.update(existing.id, { officialSubmission: 'confirmed', officialSubmissionId: 'public-123' });
  await Promise.all([rejected, receipt]);
  const rows = await store.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].officialSubmissionId, 'public-123');
  assert.equal(removed.length, 1);
  assert.equal(await files.exists(removed[0]), false);
});

test('le carnet conserve le résultat incertain puis confirmé après relecture et préparation des photos', async () => {
  const { store } = setup();
  const capture = await store.save({ stationId: '1', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  await store.update(capture.id, { officialSubmission: 'uncertain' });
  assert.equal((await store.list())[0].officialSubmission, 'uncertain');
  await store.update(capture.id, { officialSubmission: 'confirmed' });
  await store.update(capture.id, { preparation: { current: { ready: true }, reference: { ready: true } } });
  assert.equal((await store.list())[0].officialSubmission, 'confirmed');
});

test('une écriture lente de tentative ne peut pas écraser un reçu confirmé', async () => {
  const { storage, store } = setup();
  const capture = await store.save({ stationId: '1', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  const write = storage.setItem;
  let release;
  let started;
  const waiting = new Promise(resolve => { started = resolve; });
  storage.setItem = async (key, value) => {
    if (JSON.parse(value)[0]?.officialSubmission === 'uncertain') {
      started();
      await new Promise(resolve => { release = resolve; });
    }
    await write(key, value);
  };
  const attempt = store.update(capture.id, { officialSubmission: 'uncertain' });
  await waiting;
  const receipt = store.update(capture.id, { officialSubmission: 'confirmed' });
  await new Promise(resolve => setImmediate(resolve));
  release();
  await Promise.all([attempt, receipt]);
  assert.equal((await store.list())[0].officialSubmission, 'confirmed');
});

test('le suivi conserve l’identifiant et la notification après réouverture, sans marquer un nouveau dépôt à tort', async () => {
  const { store } = setup();
  const capture = await store.save({ stationId: '1', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false });
  await store.update(capture.id, { officialSubmission: 'confirmed', officialSubmissionId: 'official-1' });
  assert.equal((await store.list())[0].officialSubmissionId, 'official-1');
  assert.equal(await store.update(capture.id, { officialPublicationNotified: true }, 'obsolete-id'), undefined);
  assert.equal((await store.list())[0].officialPublicationNotified, false);
  await store.update(capture.id, { officialPublicationNotified: true }, 'official-1');
  assert.equal((await store.list())[0].officialPublicationNotified, true);
  assert.equal(await store.update(capture.id, { officialPublicationNotified: true }, 'official-1'), undefined);
});

test('copie la capture dans Documents avant de créer le brouillon', async () => {
  const { copied, getValue, store } = setup();
  const capture = await store.save({
    stationId: 'station-1',
    stationName: 'Rue de Rivoli',
    frameIndex: 2,
    imageUri: 'file:///cache/capture.jpg',
    simulated: false,
  });

  assert.deepEqual(copied, ['file:///cache/capture.jpg']);
  assert.match(capture.imageUri, /^file:\/\/\/documents\/reprise-captures\//);
  assert.equal(JSON.parse(getValue())[0].schemaVersion, 2);
});

test('migre sans crash une entrée v1 encore disponible dans le cache', async () => {
  const legacy = JSON.stringify([
    {
      id: 'station-1-1',
      stationId: 'station-1',
      frame: 3,
      imageUri: 'file:///cache/legacy.jpg',
      simulated: false,
      createdAt: '2026-08-10T12:00:00.000Z',
    },
  ]);
  const { copied, getValue, store } = setup(legacy);

  const [capture] = await store.list();
  assert.equal(capture.schemaVersion, 2);
  assert.equal(capture.frameIndex, 3);
  assert.deepEqual(copied, ['file:///cache/legacy.jpg']);
  assert.match(capture.imageUri, /^file:\/\/\/documents\/reprise-captures\//);
  assert.equal(JSON.parse(getValue())[0].schemaVersion, 2);
});

test('nettoie une référence cassée sans faire tomber le carnet', async () => {
  const broken = JSON.stringify([
    {
      schemaVersion: 2,
      id: 'station-1-1',
      stationId: 'station-1',
      frameIndex: 0,
      imageUri: 'file:///cache/missing.jpg',
      simulated: false,
      preparation: { current: false, reference: false },
      createdAt: '2026-08-10T12:00:00.000Z',
    },
  ]);
  const { getValue, store } = setup(broken);

  assert.deepEqual(await store.list(), []);
  assert.deepEqual(JSON.parse(getValue()), []);
});

test('supprime ensemble le fichier privé et ses métadonnées sans toucher Photos', async () => {
  const { getValue, removed, store } = setup();
  const capture = await store.save({
    stationId: 'station-1',
    frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg',
    simulated: false,
  });
  await store.update(capture.id, { assetId: 'photos-asset-1' });

  assert.equal(await store.remove(capture.id), true);
  assert.deepEqual(removed, [capture.imageUri]);
  assert.deepEqual(JSON.parse(getValue()), []);
});

test('retire aussi une référence Documents absente quand une copie Photos existe', async () => {
  const { store, files } = setup();
  const capture = await store.save({ stationId: 'station-1', frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg', simulated: false });
  await store.update(capture.id, { assetId: 'photos-asset-1' });
  await files.remove(capture.imageUri);
  assert.deepEqual(await store.list(), []);
});

test('autorise le brouillon durable après redémarrage mais refuse les paramètres arbitraires', async () => {
  const { store, files, storage } = setup();
  const capture = await store.save({ stationId: 'station-1', frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg', simulated: false });
  const restarted = createFieldbookStore({ storage, files });
  assert.equal(await restarted.authorizeCapture(capture.id, 'station-1', capture.imageUri), true);
  assert.equal(await restarted.authorizeCapture(capture.id, 'station-2', capture.imageUri), false);
  assert.equal(await restarted.authorizeCapture('unknown', 'station-1', capture.imageUri), false);
  assert.equal(await restarted.authorizeCapture(capture.id, 'station-1', 'file:///cache/legacy.jpg'), false);
  files.isManaged = () => false;
  assert.equal(await restarted.authorizeCapture(capture.id, 'station-1', capture.imageUri), false);
});

test('restaure les métadonnées si le fichier privé ne peut pas être supprimé', async () => {
  const { files, getValue, store } = setup();
  const capture = await store.save({
    stationId: 'station-1',
    frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg',
    simulated: false,
  });
  files.remove = async () => {
    throw new Error('disk-error');
  };

  await assert.rejects(store.remove(capture.id), /disk-error/);
  assert.equal(JSON.parse(getValue()).length, 1);
});

test('conserve les états structurés de préparation et la précision de position', async () => {
  const { getValue, store } = setup();
  const capture = await store.save({
    stationId: 'station-1',
    frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg',
    simulated: false,
    coordinate: { latitude: 48.8566, longitude: 2.3522 },
    locationPrecision: 'approximate',
  });

  const updated = await store.update(capture.id, {
    preparation: {
      current: { ready: true },
      reference: { ready: false, error: 'download-failed' },
    },
  });

  assert.equal(updated.locationPrecision, 'approximate');
  assert.deepEqual(updated.preparation, {
    current: { ready: true },
    reference: { ready: false, error: 'download-failed' },
  });
  assert.deepEqual(JSON.parse(getValue())[0].preparation, updated.preparation);
});

test('expose des états de rendu explicites pour un carnet vide ou rempli', async () => {
  const empty = getFieldbookViewState([]);
  assert.equal(empty.kind, 'empty');
  assert.equal(empty.title, 'Pas encore de photo');

  const { store } = setup();
  const capture = await store.save({
    stationId: 'station-1',
    frameIndex: 0,
    imageUri: 'file:///cache/capture.jpg',
    simulated: false,
  });
  const filled = getFieldbookViewState([capture]);
  assert.equal(filled.kind, 'filled');
  assert.equal(filled.count, 1);
});

test('une photo importée garde sa date de prise, mais un identifiant propre à l’import', async () => {
  const { store } = setup();
  const capture = await store.save({
    stationId: '1', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false,
    takenAt: '2025-05-12T12:03:22.000Z', imported: true,
    coordinate: { latitude: -33.9, longitude: -151.2 }, locationPrecision: 'precise',
  });
  assert.equal(capture.createdAt, '2025-05-12T12:03:22.000Z');
  assert.equal(capture.id, `1-${Date.parse('2026-08-11T17:00:00.000Z')}`);
  assert.equal('takenAt' in capture, false);
  const [restored] = await store.list();
  assert.equal(restored.imported, true);
  assert.deepEqual(restored.coordinate, { latitude: -33.9, longitude: -151.2 });
  assert.equal(restored.imageUri.startsWith('file:///documents/'), true);
});

test('une date de prise future ou absurde est ignorée', async () => {
  const { store } = setup();
  const future = await store.save({ stationId: '1', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false, takenAt: '2030-01-01T00:00:00.000Z' });
  assert.equal(future.createdAt, '2026-08-11T17:00:00.000Z');
  const old = await store.save({ stationId: '2', frameIndex: 0, imageUri: 'file:///cache/legacy.jpg', simulated: false, takenAt: '1989-01-01T00:00:00.000Z' });
  assert.equal(old.createdAt, '2026-08-11T17:00:00.000Z');
});
