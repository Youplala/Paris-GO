import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockPush = jest.fn();
let mockCaptures = [];
const mockFindDetail = jest.fn();

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useLocalSearchParams: () => ({
      id: '13n', frame: '0', uri: 'file:///captures/a.jpg', simulated: '0', captureId: 'a', resumed: '1', currentSaved: '1',
    }),
    useRouter: () => ({ push: mockPush, back: jest.fn() }),
    useFocusEffect: (callback) => useEffect(() => callback(), [callback]),
  };
});
jest.mock('@/services/fieldbook', () => ({ getSavedCaptures: async () => mockCaptures, saveCapture: jest.fn() }));
jest.mock('@/providers/stations-provider', () => ({
  useStations: () => ({ findDetail: mockFindDetail, findStation: () => undefined }),
}));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [] }) }));
jest.mock('@/components/before-after-slider', () => ({ BeforeAfterSlider: () => null }));
jest.mock('@/components/capture-celebration', () => ({ CaptureCelebration: () => null }));

const { ReviewScreen } = require('@/screens/review');
const base = {
  schemaVersion: 2, id: 'a', stationId: '13n', frameIndex: 0, imageUri: 'file:///captures/a.jpg', simulated: false,
  preparation: { current: { ready: true }, reference: { ready: false } }, createdAt: '2026-07-14T09:00:00Z',
};
const published = { id: 'public-1', hasRecapture: true, recaptureImage: 'public.jpg' };

let renderer;
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); mockPush.mockClear(); });
const texts = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));
const button = (label) => renderer.root.findAll((node) => typeof node.props.onPress === 'function'
  && node.findAllByType(Text).some((text) => text.props.children === label))[0];

async function open(capture) {
  mockCaptures = [capture];
  mockFindDetail.mockImplementation((id) => (id === 'public-1' ? published : { kind: 'observatoire', year: 1970, images: [] }));
  await act(async () => { renderer = create(<ReviewScreen />); });
  await act(async () => {});
}

it('une photo jamais déposée propose de contribuer', async () => {
  await open(base);
  expect(button('Contribuer à l’Observatoire')).toBeDefined();
});

it('une photo en attente montre son statut et aucun nouvel envoi', async () => {
  await open({ ...base, officialSubmission: 'confirmed', officialSubmissionId: 'pending-1' });
  expect(texts()).toContain('En attente de publication');
  expect(texts().some((text) => text.includes('plusieurs jours'))).toBe(true);
  expect(button('Contribuer à l’Observatoire')).toBeUndefined();
});

it('une photo publiée ouvre sa fiche publique', async () => {
  await open({ ...base, officialSubmission: 'confirmed', officialSubmissionId: 'public-1' });
  expect(texts()).toContain('Publiée');
  await act(async () => button('Voir la fiche publique').props.onPress());
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'public-1' } });
});

it('un dépôt incertain invite à vérifier avant tout renvoi', async () => {
  await open({ ...base, officialSubmission: 'uncertain' });
  expect(texts()).toContain('Dépôt à vérifier');
  expect(button('Contribuer à l’Observatoire')).toBeUndefined();
  await act(async () => button('Vérifier le dépôt').props.onPress());
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/official-submit', params: expect.objectContaining({ captureId: 'a' }) }));
});

it('un reçu sans identifiant le signale : pas de suivi automatique', async () => {
  await open({ ...base, officialSubmission: 'confirmed' });
  expect(texts().some((text) => text.includes('ne pourra pas signaler automatiquement'))).toBe(true);
});
