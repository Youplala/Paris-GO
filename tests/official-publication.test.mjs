import assert from 'node:assert/strict';
import test from 'node:test';
import { capturePublicationStatus, contributionSummary, countPublicationStatuses, createPublicationMonitor, PUBLICATION_LABELS } from '../src/services/official-publication.ts';

const capture = { id: 'local-1', simulated: false, officialSubmission: 'confirmed', officialSubmissionId: '1abc' };
const photo = { id: '1abc', hasRecapture: true, recaptureImage: 'public.jpg' };

test('seul l’identifiant officiel exact avec une photo publiée confirme la publication', () => {
  assert.equal(capturePublicationStatus(capture, () => photo), 'published');
  assert.equal(capturePublicationStatus(capture, () => ({ ...photo, id: 'autre' })), 'received');
  assert.equal(capturePublicationStatus(capture, () => ({ ...photo, hasRecapture: false })), 'received');
  assert.equal(capturePublicationStatus({ ...capture, officialSubmissionId: undefined }, () => photo), 'received');
  assert.equal(capturePublicationStatus({ ...capture, officialSubmission: 'uncertain' }, () => photo), 'uncertain');
  assert.equal(capturePublicationStatus({ ...capture, simulated: true }, () => photo), 'draft');
});

test('un nouveau relevé annonce la publication une seule fois, y compris lors de scans concurrents', async () => {
  let stored = { ...capture };
  const notifications = [];
  const monitor = createPublicationMonitor({
    list: async () => [stored],
    markNotified: async item => {
      assert.equal(item.officialSubmissionId, '1abc');
      stored = { ...stored, officialPublicationNotified: true };
      return true;
    },
    notify: items => notifications.push(items.map(item => item.id)),
  });
  await monitor.check(() => undefined); // ancien relevé ou hors connexion
  assert.equal(notifications.length, 0);
  await Promise.all([monitor.check(() => photo), monitor.check(() => photo)]);
  assert.deepEqual(notifications, [['local-1']]);
  const reopened = createPublicationMonitor({
    list: async () => [stored], markNotified: async () => assert.fail('déjà annoncé'), notify: () => assert.fail('doublon'),
  });
  await reopened.check(() => photo);
});

test('un problème de stockage ne marque pas de succès et un scan ultérieur peut reprendre', async () => {
  let fail = true;
  let notified = false;
  const monitor = createPublicationMonitor({
    list: async () => [capture],
    markNotified: async () => { if (fail) throw new Error('storage unavailable'); return true; },
    notify: () => { notified = true; },
  });
  await assert.rejects(monitor.check(() => photo));
  assert.equal(notified, false);
  fail = false;
  await monitor.check(() => photo);
  assert.equal(notified, true);
});

test('les statuts se comptent par photo, sans démo, et se résument par priorité', () => {
  const pending = Array.from({ length: 10 }, (_, index) => ({ ...capture, officialSubmissionId: `p${index}` }));
  const counts = countPublicationStatuses([
    ...pending,
    capture,
    { ...capture, officialSubmission: 'uncertain', officialSubmissionId: undefined },
    { ...capture, officialSubmission: undefined, officialSubmissionId: undefined },
    { ...capture, simulated: true },
  ], id => id === '1abc' ? photo : undefined);
  assert.deepEqual(counts, { draft: 1, uncertain: 1, received: 10, published: 1 });
  assert.deepEqual(contributionSummary(counts).map(item => item.label), ['1 à vérifier', '1 publiée', '10 en attente']);
  assert.deepEqual(contributionSummary({ draft: 3, uncertain: 0, received: 0, published: 2 }).map(item => item.label), ['2 publiées']);
  assert.deepEqual(Object.values(PUBLICATION_LABELS), ['À contribuer', 'Dépôt à vérifier', 'En attente de publication', 'Publiée']);
});
