import React from 'react';
import { act, create } from 'react-test-renderer';

import { createPhotoImportSession } from '@/services/photo-import-session';
import { PhotoImportNavigator } from '@/components/photo-import-navigator';
import { isOfficialCaptureAuthorized } from '@/services/official-capture-authority';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('@/services/photo-import', () => ({ importPhoto: jest.fn() }));
let mockSession: ReturnType<typeof createPhotoImportSession>;
jest.mock('@/hooks/use-photo-import-session', () => ({
  usePhotoImportSession: () => {
    const { useSyncExternalStore } = jest.requireActual('react');
    return useSyncExternalStore(mockSession.subscribe, mockSession.getSnapshot);
  },
}));
jest.mock('@/services/photo-import-session', () => {
  const actual = jest.requireActual('@/services/photo-import-session');
  return { ...actual, photoImportSession: {
    initialize: () => mockSession.initialize(), takeNavigation: () => mockSession.takeNavigation(),
    dismissRecovery: () => mockSession.dismissRecovery(),
  } };
});
const mockRouter = { replace: jest.fn(), push: jest.fn() };
let mockNavigation: { key: string } | undefined;
const mockFindDetail = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useRootNavigationState: () => mockNavigation }));
jest.mock('@/providers/stations-provider', () => ({ useStations: () => ({ findDetail: mockFindDetail }) }));
const intent = { version: 1, startedAt: Date.now(), stationId: '13n', frameIndex: 2, source: 'files' };
let renderer: ReturnType<typeof create> | undefined;
beforeEach(() => {
  jest.clearAllMocks();
  mockNavigation = { key: 'root' };
  mockFindDetail.mockReturnValue({ id: '13n' });
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });
function session(raw: string | null, pick = jest.fn(async () => undefined)) {
  mockSession = createPhotoImportSession({ storage: {
    getItem: async () => raw, setItem: async () => {}, removeItem: async () => {},
  }, pick });
  return mockSession;
}
async function mount() { await act(async () => { renderer = create(<PhotoImportNavigator />); }); }

it('attend Expo Router puis revient à la mission interrompue sans ouvrir le sélecteur', async () => {
  const pick = jest.fn(async () => undefined);
  session(JSON.stringify(intent), pick);
  mockNavigation = undefined;
  await mount();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  mockNavigation = { key: 'root' };
  await act(async () => renderer!.update(<PhotoImportNavigator />));
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/align/[id]', params: {
    id: '13n', frame: '2', importStatus: 'interrupted', importSource: 'files',
  } });
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(pick).not.toHaveBeenCalled();
  expect(isOfficialCaptureAuthorized('13n', 'file:///arbitrary.jpg')).toBe(false);
  await act(async () => { renderer!.unmount(); renderer = undefined; });
  await mount();
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
});

it('un résultat tardif après remontage ouvre une seule revue et garde GPS et origine imported', async () => {
  let resolve!: (value: any) => void;
  session(null, jest.fn(() => new Promise(r => { resolve = r; })) as any);
  await mount();
  let pending!: Promise<void>;
  await act(async () => { pending = mockSession.start('files', { stationId: '13n', frameIndex: 2 }); });
  await act(async () => { renderer!.unmount(); renderer = undefined; });
  await act(async () => {
    resolve({ uri: 'file:///normalized.jpg', coordinate: { latitude: 48.85, longitude: 2.35 } });
    await pending;
  });
  await mount();
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/capture-review', params: expect.objectContaining({
    id: '13n', frame: '2', uri: 'file:///normalized.jpg', imported: '1', simulated: '0',
    latitude: '48.85', longitude: '2.35', locationPrecision: 'precise',
  }) });
  expect(isOfficialCaptureAuthorized('13n', 'file:///normalized.jpg')).toBe(true);
  await act(async () => renderer!.update(<PhotoImportNavigator />));
  resolve({ uri: 'file:///normalized.jpg' });
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
});

it('une intention pour une mission disparue revient à un accueil utilisable', async () => {
  session(JSON.stringify(intent));
  const dismiss = jest.spyOn(mockSession, 'dismissRecovery');
  mockFindDetail.mockReturnValue(undefined);
  await mount();
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it('annuler ne crée aucune revue ni sauvegarde et ne rouvre aucun écran', async () => {
  session(null);
  await mount();
  await act(async () => { await mockSession.start('files', { stationId: '13n', frameIndex: 2 }); });
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});
