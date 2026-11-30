import { createPhotoImportSession, IMPORT_INTENT_KEY, IMPORT_INTENT_TTL_MS } from '@/services/photo-import-session';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));
jest.mock('@/services/photo-import', () => ({ importPhoto: jest.fn() }));

const context = { stationId: '13n', frameIndex: 2, referenceUri: 'https://example.test/archive.jpg' };
const photo = { uri: 'file:///cache/normalized.jpg', coordinate: { latitude: 48.85, longitude: 2.35 } };
const now = 10000000;
const intent = { version: 1, startedAt: now, stationId: '13n', frameIndex: 2, source: 'files' };
function setup(initial: string | null = null) {
  let value = initial;
  let resolve!: (value: typeof photo | undefined) => void;
  const pick = jest.fn(() => new Promise<typeof photo | undefined>(r => { resolve = r; }));
  const storage = {
    getItem: jest.fn(async () => value),
    setItem: jest.fn(async (_key: string, next: string) => { value = next; }),
    removeItem: jest.fn(async () => { value = null; }),
  };
  return { session: createPhotoImportSession({ storage, pick, now: () => now }), storage, pick,
    resolve: (result: typeof photo | undefined) => resolve(result), stored: () => value };
}

it('écrit seulement l’intention avant le sélecteur et bloque deux imports simultanés', async () => {
  const { session, pick, stored, resolve } = setup();
  const pending = session.start('files', context);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  expect(JSON.parse(stored()!)).toEqual(intent);
  expect(stored()).not.toContain('uri');
  await session.start('files', context);
  expect(pick).toHaveBeenCalledTimes(1);
  resolve(photo); await pending;
});

it('une mort du processus restaure le contexte sans rouvrir ni inventer de résultat', async () => {
  const { session, storage, pick, stored } = setup(JSON.stringify(intent));
  await session.initialize();
  expect(session.getSnapshot()).toEqual({ phase: 'interrupted', intent });
  expect(pick).not.toHaveBeenCalled();
  expect(session.takeNavigation()).toEqual({ phase: 'interrupted', intent });
  expect(session.takeNavigation()).toBeUndefined();
  // Le contexte reste récupérable après une deuxième mort, tant qu'aucun choix n'est fait.
  expect(JSON.parse(stored()!)).toEqual(intent);
  await session.dismissRecovery();
  expect(storage.removeItem).toHaveBeenCalledWith(IMPORT_INTENT_KEY);
  expect(stored()).toBeNull();
});

it('repart de la vraie intention écrite par un import actif, sans reprendre la promesse morte', async () => {
  const { session, storage, pick, resolve } = setup();
  const pending = session.start('files', context);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  const freshPick = jest.fn(async () => undefined);
  const restarted = createPhotoImportSession({ storage, pick: freshPick, now: () => now });
  await restarted.initialize();
  expect(restarted.takeNavigation()).toEqual({ phase: 'interrupted', intent });
  expect(freshPick).not.toHaveBeenCalled();
  expect(pick).toHaveBeenCalledTimes(1);
  // La promesse de l'ancien processus n'a aucun écouteur du nouveau processus.
  resolve(photo); await pending;
  expect(restarted.takeNavigation()).toBeUndefined();
});

it('un résultat tardif survit au démontage de ses écouteurs et se consomme exactement une fois', async () => {
  const { session, resolve, stored } = setup();
  const listener = jest.fn();
  const unsubscribe = session.subscribe(listener);
  const pending = session.start('files', context);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  unsubscribe();
  // Remontage du navigateur pendant que le sélecteur est encore ouvert.
  await session.initialize();
  expect(session.getSnapshot().phase).toBe('picking');
  resolve(photo); await pending;
  const result = session.takeNavigation();
  expect(result).toEqual({ phase: 'ready', intent, context, photo });
  resolve(photo); // Une livraison répétée ne peut pas produire une seconde navigation/sauvegarde.
  expect(session.takeNavigation()).toBeUndefined();
  expect(stored()).toBeNull();
});

it('l’annulation nettoie puis une deuxième tentative reste possible', async () => {
  const { session, resolve, stored, pick } = setup();
  const first = session.start('files', context);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  resolve(undefined); await first;
  expect(session.getSnapshot().phase).toBe('idle');
  expect(stored()).toBeNull();
  const second = session.start('files', context);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  resolve(photo); await second;
  expect(pick).toHaveBeenCalledTimes(2);
  expect(session.takeNavigation()?.phase).toBe('ready');
});

it.each([
  '{', JSON.stringify({ ...intent, version: 2 }),
  JSON.stringify({ ...intent, startedAt: now - IMPORT_INTENT_TTL_MS - 1 }),
  JSON.stringify({ ...intent, startedAt: now + 1 }),
  JSON.stringify({ ...intent, frameIndex: -1 }), JSON.stringify({ ...intent, source: 'url' }),
  JSON.stringify({ ...intent, stationId: '../../secret' }),
  JSON.stringify({ ...intent, uri: 'file:///arbitrary.jpg' }),
])('nettoie une intention obsolète ou corrompue (%s)', async raw => {
  const { session, stored, pick } = setup(raw);
  await session.initialize();
  expect(session.getSnapshot().phase).toBe('idle');
  expect(session.takeNavigation()).toBeUndefined();
  expect(stored()).toBeNull();
  expect(pick).not.toHaveBeenCalled();
});

it('une écriture refusée laisse une erreur exploitable sans ouvrir le sélecteur', async () => {
  const { session, storage, pick } = setup();
  storage.setItem.mockRejectedValueOnce(new Error('disque plein'));
  await session.start('files', context);
  expect(session.getSnapshot().phase).toBe('failed');
  expect(pick).not.toHaveBeenCalled();
});

it('une erreur de conversion ne produit ni photo ni sauvegarde et nettoie l’intention', async () => {
  const { session, pick, stored } = setup();
  pick.mockRejectedValueOnce(new Error('format invalide'));
  await session.start('files', context);
  expect(session.takeNavigation()?.phase).toBe('failed');
  expect(stored()).toBeNull();
});

it('un stockage illisible ne bloque pas le démarrage et ne crée aucun résultat', async () => {
  const { session, storage, pick } = setup();
  storage.getItem.mockRejectedValueOnce(new Error('indisponible'));
  await session.initialize();
  expect(session.getSnapshot().phase).toBe('idle');
  expect(session.takeNavigation()).toBeUndefined();
  expect(pick).not.toHaveBeenCalled();
});
