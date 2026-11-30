import assert from 'node:assert/strict';
import test from 'node:test';
import { awaitingActionLabel, awaitingActionReminder, countAwaitingAction, capturePublicationStatus, contributionSummary, countPublicationStatuses, createPublicationMonitor, photosAwaitingAction, PUBLICATION_LABELS } from '../src/services/official-publication.ts';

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

test('la pastille de Mes photos compte les photos à contribuer et les dépôts à vérifier, jamais les démos', () => {
  const captures = [
    { simulated: false },
    { simulated: false },
    { simulated: true },
    { simulated: false, officialSubmission: 'uncertain' },
    { simulated: false, officialSubmission: 'confirmed', officialSubmissionId: '1abc' },
  ];
  const counts = countPublicationStatuses(captures, () => undefined);
  assert.equal(photosAwaitingAction(counts), 3);
  assert.equal(awaitingActionLabel(counts), '2 photos à contribuer · 1 dépôt à vérifier');
  assert.equal(awaitingActionLabel({ draft: 1, uncertain: 0, received: 4, published: 2 }), '1 photo à contribuer');
  assert.equal(awaitingActionLabel({ draft: 0, uncertain: 0, received: 4, published: 2 }), '');
});

test('« à contribuer » n’apparaît dans le résumé que sur demande', () => {
  const counts = { draft: 2, uncertain: 0, received: 1, published: 0 };
  assert.deepEqual(contributionSummary(counts).map(item => item.status), ['received']);
  assert.deepEqual(contributionSummary(counts, { includeDraft: true }).map(item => item.status), ['received', 'draft']);
});

test('le rappel de l’accueil met le dépôt à vérifier en titre, les photos à contribuer dessous', () => {
  assert.deepEqual(awaitingActionReminder({ draft: 2, uncertain: 1, received: 0, published: 0 }), { title: '1 dépôt à vérifier', detail: 'Et 2 photos à contribuer' });
  assert.deepEqual(awaitingActionReminder({ draft: 0, uncertain: 2, received: 0, published: 0 }), { title: '2 dépôts à vérifier', detail: 'Avant tout nouvel envoi' });
  assert.deepEqual(awaitingActionReminder({ draft: 1, uncertain: 0, received: 3, published: 0 }), { title: '1 photo à contribuer', detail: 'Les envoyer à l’Observatoire' });
});

test('la pastille oublie les photos à contribuer de plus d’une semaine, jamais les dépôts à vérifier', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  const day = 24 * 60 * 60 * 1000;
  const at = (days) => new Date(now - days * day).toISOString();
  const captures = [
    { simulated: false, createdAt: at(1) },
    { simulated: false, createdAt: at(6.9) },
    { simulated: false, createdAt: at(8) },
    { simulated: false, createdAt: at(30), officialSubmission: 'uncertain' },
    { simulated: true, createdAt: at(1) },
  ];
  assert.deepEqual(countAwaitingAction(captures, () => undefined, now), { draft: 2, uncertain: 1 });
});
