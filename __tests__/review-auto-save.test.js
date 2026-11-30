import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockBack = jest.fn();
const mockDismiss = jest.fn();
const mockSave = jest.fn();
const mockAddToLibrary = jest.fn();
const mockDelete = jest.fn(async () => true);
let mockParams;

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({ push: jest.fn(), back: mockBack, dismiss: mockDismiss, canDismiss: () => true }),
    useFocusEffect: (callback) => useEffect(() => callback(), [callback]),
  };
});
jest.mock('@/services/fieldbook', () => ({
  getSavedCaptures: async () => [],
  saveCapture: (...args) => mockSave(...args),
  addCaptureToLibrary: (...args) => mockAddToLibrary(...args),
  deleteCapture: (...args) => mockDelete(...args),
}));
jest.mock('@/hooks/use-station-detail', () => ({
  useStationDetail: () => ({ detail: { kind: 'observatoire', name: 'Pont Marie', year: 1970, images: [] } }),
}));
jest.mock('@/providers/stations-provider', () => ({
  useStations: () => ({ findDetail: () => undefined, findStation: () => undefined }),
}));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [] }) }));
jest.mock('@/components/before-after-slider', () => ({ BeforeAfterSlider: () => null }));
jest.mock('@/components/capture-celebration', () => ({ CaptureCelebration: () => null }));

const { ReviewScreen } = require('@/screens/review');
const capture = {
  schemaVersion: 2, id: 'nouvelle', stationId: '13n', frameIndex: 0, imageUri: 'file:///captures/n.jpg', simulated: false,
  preparation: { current: { ready: false }, reference: { ready: false } }, createdAt: '2026-11-30T09:00:00Z',
};

let renderer;
beforeEach(() => {
  jest.useFakeTimers();
  mockParams = { id: '13n', frame: '0', uri: 'file:///tmp/n.jpg', simulated: '0' };
  mockSave.mockResolvedValue({ capture, savedToLibrary: false });
  mockAddToLibrary.mockResolvedValue({ capture, savedToLibrary: true });
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  jest.clearAllMocks();
  jest.useRealTimers();
});
const texts = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));
const button = (label) => renderer.root.findAll((node) => typeof node.props.onPress === 'function'
  && node.findAllByType(Text).some((text) => text.props.children === label))[0];

async function open() {
  await act(async () => { renderer = create(<ReviewScreen />); });
  await act(async () => {});
}
// Sans photo de 1970 chargée, l'animation s'efface d'elle-même après 5 s.
async function finishCelebration() {
  await act(async () => { jest.advanceTimersByTime(5000); });
  await act(async () => {});
}

it('une nouvelle photo est gardée dès l’arrivée, une seule fois, sans bouton « Garder »', async () => {
  await open();
  await act(async () => renderer.update(<ReviewScreen />));
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ stationId: '13n', stationName: 'Pont Marie' }), { library: false });
  expect(button('Garder dans mon carnet')).toBeUndefined();
  // Photos attend la fin de l'animation, pour que sa demande d'autorisation ne la coupe pas.
  expect(mockAddToLibrary).not.toHaveBeenCalled();
  expect(texts()).toContain('Gardée dans Mes photos.');
  await finishCelebration();
  expect(mockAddToLibrary).toHaveBeenCalledWith(capture);
  expect(texts()).toContain('Dans Mes photos et dans Photos (Récents).');
});

it('une photo rouverte depuis Mes photos n’est pas enregistrée une seconde fois', async () => {
  mockParams = { ...mockParams, captureId: 'nouvelle', resumed: '1', currentSaved: '1' };
  await open();
  expect(mockSave).not.toHaveBeenCalled();
  expect(button('Plus tard')).toBeUndefined();
});

it('« Plus tard » ferme la revue et le viseur, « Refaire » remplace la photo', async () => {
  await open();
  await act(async () => button('Plus tard').props.onPress());
  expect(mockDismiss).toHaveBeenCalledWith(2);
  await act(async () => button('Refaire la photo').props.onPress());
  expect(mockDelete).toHaveBeenCalledWith('nouvelle');
  expect(mockBack).toHaveBeenCalled();
});

it('un échec d’enregistrement se dit et se réessaie', async () => {
  mockSave.mockRejectedValueOnce(new Error('disque plein'));
  await open();
  expect(texts()).toContain('La photo n’a pas pu être ajoutée à Mes photos.');
  await act(async () => button('Réessayer').props.onPress());
  expect(mockSave).toHaveBeenCalledTimes(2);
  expect(texts()).toContain('Gardée dans Mes photos.');
});
