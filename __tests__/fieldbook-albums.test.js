import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockPush = jest.fn();
const capture = (id, createdAt) => ({
  schemaVersion: 2, id, stationId: '13n', stationName: '995', frameIndex: 0,
  imageUri: `file:///captures/${id}.jpg`, simulated: false,
  preparation: { current: { ready: false }, reference: { ready: false } }, createdAt,
});

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (callback) => useEffect(() => callback(), [callback]),
  };
});
let mockCaptures = [];
const defaultCaptures = () => [
  capture('a', '2026-07-14T09:00:00Z'),
  capture('b', '2026-07-14T10:00:00Z'),
  capture('c', '2025-06-21T10:00:00Z'),
  capture('d', '2025-06-21T11:00:00Z'),
];
jest.mock('@/services/fieldbook', () => ({
  getSavedCaptures: async () => mockCaptures,
  deleteCapture: jest.fn(),
}));
jest.mock('@/services/album-title-store', () => ({
  albumTitleStore: { list: async () => ({ '2026-07-14': 'Autour du Champ-de-Mars' }) },
}));
const mockStations = {
  refresh: jest.fn(async () => undefined),
  findDetail: () => ({ kind: 'archive-1970', year: 1970, archiveLinks: [], archiveMetadata: [], images: [] }),
  findStation: () => ({ frameCount: 32 }),
  stations: [{
    id: '14s', name: '839', kind: 'archive-1970', year: 1970, approximate: true, source: 'archive-local',
    coordinate: { latitude: 48.8302, longitude: 2.3201 }, frameCount: 24, remainingCount: 12,
  }],
};
jest.mock('@/providers/stations-provider', () => ({ useStations: () => mockStations }));
jest.mock('react-native-safe-area-context', () => {
  const { View: MockView } = require('react-native');
  return { SafeAreaView: (props) => <MockView {...props} /> };
});

const { FieldbookScreen } = require('@/screens/fieldbook');

let renderer;
beforeEach(() => {
  mockCaptures = defaultCaptures();
  mockStations.findDetail = () => ({ kind: 'archive-1970', year: 1970, archiveLinks: [], archiveMetadata: [], images: [] });
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); mockPush.mockClear(); });
const texts = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));

it('ouvre le carnet sur les balades, titres choisis compris, et bascule vers les photos', async () => {
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  expect(texts()).toEqual(expect.arrayContaining([
    'Carnet', '2 balades · 4 photos', 'Balades · 2', 'Photos · 4',
    'Autour du Champ-de-Mars', 'Balade du 21 juin 2025', '2 photos', 'Secteur 995',
    'MES BADGES', '1/3', 'Première photo', '4/10', 'Secteur complété',
  ]));

  const album = renderer.root.find((node) => typeof node.props.onPress === 'function'
    && (node.props.accessibilityLabel ?? '').startsWith('Autour du Champ-de-Mars'));
  await act(async () => album.props.onPress());
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/album/[id]', params: { id: '2026-07-14' } });

  const photosTab = renderer.root.find((node) => node.props.accessibilityRole === 'tab'
    && typeof node.props.onPress === 'function'
    && node.findAllByType(Text).some((text) => [].concat(text.props.children).join('') === 'Photos · 4'));
  await act(async () => photosTab.props.onPress());
  expect(texts()).toEqual(expect.arrayContaining(['Secteur 995 · photo 1']));
  expect(texts()).not.toContain('À déposer');
  expect(texts().some((text) => /^14 juil\./.test(text))).toBe(true);
});

it('ouvre les actions d’une reprise depuis la grille des photos', async () => {
  const { ActionSheetIOS } = require('react-native');
  const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options, callback) => callback(0));
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  const photosTab = renderer.root.find((node) => node.props.accessibilityRole === 'tab'
    && node.findAllByType(Text).some((text) => [].concat(text.props.children).join('') === 'Photos · 4'));
  await act(async () => photosTab.props.onPress());
  const tile = renderer.root.findAll((node) => typeof node.props.onPress === 'function'
    && (node.props.accessibilityHint ?? '') === 'Ouvre les actions de cette photo')[0];
  await act(async () => tile.props.onPress());
  expect(sheet).toHaveBeenCalledWith(
    expect.objectContaining({
      options: ['Comparer avec la photo d’archive', 'Contribuer à l’Observatoire', 'Partager', 'Supprimer', 'Annuler'],
      destructiveButtonIndex: 3,
      cancelButtonIndex: 4,
    }),
    expect.any(Function),
  );
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/capture-review' }));
});

it('une seule photo aujourd’hui : pas de balade, mais la 2ᵉ photo la plus proche à refaire', async () => {
  mockCaptures = [{ ...capture('seule', new Date().toISOString()), coordinate: { latitude: 48.83, longitude: 2.32 } }];
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  expect(texts()).toEqual(expect.arrayContaining([
    'Balades · 0', 'Photos · 1', 'Votre balade du jour commence', '2ᵉ photo', 'Secteur 839, juste à côté', '12 photos à refaire',
  ]));
  expect(texts().some((text) => text.startsWith('Balade du'))).toBe(false);
  const add = renderer.root.find((node) => typeof node.props.onPress === 'function'
    && (node.props.accessibilityLabel ?? '').startsWith('Ajouter une deuxième photo'));
  await act(async () => add.props.onPress());
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: '14s' } });
});

it('distingue le dépôt reçu de la publication et ouvre la fiche officielle correspondante', async () => {
  mockCaptures = [
    { ...capture('reçue', '2026-07-14T09:00:00Z'), officialSubmission: 'confirmed', officialSubmissionId: 'pending-id' },
    { ...capture('publiée', '2026-07-14T10:00:00Z'), officialSubmission: 'confirmed', officialSubmissionId: 'public-id' },
  ];
  mockStations.findDetail = id => id === 'public-id' ? { id, hasRecapture: true, recaptureImage: 'public.jpg' } : undefined;
  await act(async () => { renderer = create(<FieldbookScreen />); });
  expect(texts()).toEqual(expect.arrayContaining(['Suivi des contributions', 'Reçue · en attente de publication', 'Publiée sur l’Observatoire']));
  const row = renderer.root.findAll(node => typeof node.props.onPress === 'function'
    && node.props.accessibilityRole === 'button'
    && node.findAllByType(Text).some(text => text.props.children === 'Publiée sur l’Observatoire'))[0];
  await act(async () => row.props.onPress());
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'public-id' } });
});
