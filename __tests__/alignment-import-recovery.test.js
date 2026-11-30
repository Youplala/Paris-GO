import React from 'react';
import { act, create } from 'react-test-renderer';
import { BackHandler, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

let mockParams;
const mockRouter = { back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => false };
const mockStart = jest.fn(async () => {});
const mockDismissRecovery = jest.fn(async () => {});
const mockState = { phase: 'idle' };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, jest.fn(), jest.fn()] }));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('@/services/photo-import-session', () => ({ photoImportSession: {
  start: (...args) => mockStart(...args), dismissRecovery: () => mockDismissRecovery(),
} }));
jest.mock('@/hooks/use-photo-import-session', () => ({ usePhotoImportSession: () => mockState }));
jest.mock('@/hooks/use-station-detail', () => ({ useStationDetail: () => ({ detail: {
  name: 'Mission synthétique', kind: 'observatoire', images: [{ uri: 'https://example.test/archive.jpg' }],
} }) }));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [], loading: false }) }));
jest.mock('@/hooks/use-camera-lenses', () => ({ useCameraLenses: () => ({ lenses: [], activeLabel: '1×', onAvailableLensesChanged: jest.fn() }) }));
jest.mock('@/hooks/use-image-aspect-ratio', () => ({ useImageAspectRatio: () => ({ aspectRatio: 1.5 }) }));
const { AlignmentScreen } = require('@/screens/alignment');
let renderer;
beforeEach(() => {
  mockParams = { id: '13n', frame: '0', importStatus: 'interrupted', importSource: 'files' };
  mockState.phase = 'idle';
  jest.clearAllMocks();
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); renderer = undefined; jest.restoreAllMocks(); });
const texts = () => renderer.root.findAllByType(Text).map(node => [].concat(node.props.children).join(''));
const button = label => renderer.root.findAll(node => typeof node.props.onPress === 'function'
  && node.findAllByType(Text).some(text => text.props.children === label))[0];
async function open() { await act(async () => { renderer = create(<GestureHandlerRootView><AlignmentScreen /></GestureHandlerRootView>); }); }

it('montre le contexte perdu sans réouverture puis lance seulement au réessai explicite', async () => {
  await open();
  expect(texts().some(text => text.includes('sélection n’a pas pu être récupérée'))).toBe(true);
  expect(texts().some(text => text.includes('Mission synthétique'))).toBe(true);
  expect(mockStart).not.toHaveBeenCalled();
  expect(mockDismissRecovery).not.toHaveBeenCalled();
  await act(async () => button('Réessayer l’import').props.onPress());
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockStart).toHaveBeenCalledWith('files', { stationId: '13n', frameIndex: 0, referenceUri: 'https://example.test/archive.jpg' });
  expect(button('Réessayer l’import')).toBeUndefined();
});

it('continuer sans importer et fermer restent possibles sans nouvelle sélection', async () => {
  await open();
  await act(async () => button('Continuer sans importer').props.onPress());
  expect(button('Réessayer l’import')).toBeUndefined();
  expect(mockStart).not.toHaveBeenCalled();
  expect(mockDismissRecovery).toHaveBeenCalledTimes(1);
  const close = renderer.root.findAll(node => node.props.accessibilityLabel === 'Fermer le viseur'
    && typeof node.props.onPress === 'function')[0];
  await act(async () => close.props.onPress());
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
});

it('Retour depuis la reprise abandonne l’intention puis rend la navigation disponible', async () => {
  let back;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, callback) => {
    back = callback;
    return { remove: jest.fn() };
  });
  await open();
  await act(async () => { expect(back()).toBe(true); });
  expect(mockDismissRecovery).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/');
  expect(mockStart).not.toHaveBeenCalled();
});

it('Retour ne termine pas le viseur pendant le lancement du sélecteur', async () => {
  let back;
  const remove = jest.fn();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, callback) => {
    back = callback;
    return { remove };
  });
  mockState.phase = 'picking';
  await open();
  expect(back()).toBe(true);
  const close = renderer.root.findAll(node => node.props.accessibilityLabel === 'Fermer le viseur'
    && typeof node.props.onPress === 'function')[0];
  await act(async () => close.props.onPress());
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await act(async () => renderer.unmount()); renderer = undefined;
  expect(remove).toHaveBeenCalled();
});
