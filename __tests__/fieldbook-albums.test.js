import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockPush = jest.fn();
let mockParams = {};
const capture = (id, createdAt) => ({
  schemaVersion: 2, id, stationId: '13n', stationName: '995', frameIndex: 0,
  imageUri: `file:///captures/${id}.jpg`, simulated: false,
  preparation: { current: { ready: false }, reference: { ready: false } }, createdAt,
});

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useLocalSearchParams: () => mockParams,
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
  return { SafeAreaView: (props) => <MockView {...props} />, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

const { FieldbookScreen } = require('@/screens/fieldbook');

let renderer;
beforeEach(() => {
  mockParams = {};
  mockCaptures = defaultCaptures();
  mockStations.findDetail = () => ({ kind: 'archive-1970', year: 1970, archiveLinks: [], archiveMetadata: [], images: [] });
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); mockPush.mockClear(); });
const texts = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));

it('ouvre le carnet sur les balades, titres choisis compris, et bascule vers les photos', async () => {
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  expect(texts()).toEqual(expect.arrayContaining([
    'Mes photos', 'Balades · 2', 'Photos · 4',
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
  // Le lieu seul : les vignettes d'un même lieu se distinguent par leur image et leur date.
  expect(texts()).toEqual(expect.arrayContaining(['Secteur 995']));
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

// Dix dépôts en attente, deux publiés, un incertain, un brouillon : des statuts sur les photos,
// pas une liste de suivi à part.
const contributionCaptures = () => [
  ...Array.from({ length: 10 }, (_, index) => ({
    ...capture(`attente-${index}`, `2026-07-14T${String(8 + index).padStart(2, '0')}:00:00Z`),
    officialSubmission: 'confirmed', officialSubmissionId: `pending-${index}`,
  })),
  { ...capture('publiée-1', '2026-07-15T09:00:00Z'), officialSubmission: 'confirmed', officialSubmissionId: 'public-1' },
  { ...capture('publiée-2', '2026-07-15T10:00:00Z'), officialSubmission: 'confirmed', officialSubmissionId: 'public-2' },
  { ...capture('incertaine', '2026-07-15T11:00:00Z'), officialSubmission: 'uncertain' },
  capture('brouillon', '2026-07-15T12:00:00Z'),
];
const publishedDetail = id => id.startsWith('public-') ? { id, hasRecapture: true, recaptureImage: 'public.jpg' } : undefined;
const pressable = predicate => renderer.root.findAll(node => typeof node.props.onPress === 'function' && predicate(node))[0];
const labelOf = node => node.props.accessibilityLabel ?? '';

it('relie les contributions aux photos : compteurs filtrants, statuts sur les balades, aucune liste à part', async () => {
  mockCaptures = contributionCaptures();
  mockStations.findDetail = publishedDetail;
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  expect(texts()).not.toContain('Suivi des contributions');
  // Le Carnet s'ouvre toujours sur les balades ; leurs couvertures portent le statut groupé.
  // Une seule barre, une colonne par statut, dans l'ordre : ce qui demande une action d'abord.
  // « À contribuer » y figure dans Mes photos : c'est ce qu'annonce la pastille de l'onglet.
  const strip = renderer.root.findAll(node => typeof node.props.onPress === 'function'
    && (node.props.accessibilityHint ?? '').startsWith('Affiche')).map(labelOf);
  expect(strip).toEqual(['1 à vérifier', '2 publiées', '10 en attente', '1 à contribuer']);
  const covers = renderer.root.findAll(node => typeof node.props.onPress === 'function' && /^(Balade du|Autour du)/.test(labelOf(node)));
  expect(covers.map(labelOf)).toEqual(expect.arrayContaining([
    expect.stringContaining('10 en attente'),
    expect.stringMatching(/1 à vérifier.*2 publiées|2 publiées.*1 à vérifier/),
  ]));
  expect(texts().filter(text => text === 'À contribuer')).toHaveLength(0);

  // Un compteur bascule sur la grille filtrée : dix photos, dix pastilles, une explication.
  const pending = pressable(node => (node.props.accessibilityHint ?? '').startsWith('Affiche')
    && labelOf(node) === '10 en attente');
  await act(async () => pending.props.onPress());
  const tiles = () => renderer.root.findAll(node => typeof node.props.onPress === 'function'
    && node.props.accessibilityHint === 'Ouvre les actions de cette photo');
  expect(tiles()).toHaveLength(10);
  expect(texts()).toContain('Photos · 10/14');
  expect(tiles().every(tile => labelOf(tile).endsWith('En attente de publication'))).toBe(true);
  expect(texts().some(text => text.includes('La modération peut prendre plusieurs jours'))).toBe(true);

  // Une photo reçue n'offre aucun nouvel envoi.
  const { ActionSheetIOS } = require('react-native');
  const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  sheet.mockClear();
  await act(async () => tiles()[0].props.onPress());
  expect(sheet.mock.calls[0][0].options).toEqual(['Voir la comparaison et le statut', 'Partager', 'Supprimer', 'Annuler']);
  expect(sheet.mock.calls[0][0].destructiveButtonIndex).toBe(2);

  // Retoucher le compteur actif rend toutes les photos, chacune avec son statut.
  await act(async () => pending.props.onPress());
  expect(tiles()).toHaveLength(14);
  expect(texts().filter(text => text === 'À contribuer')).toHaveLength(1);
  expect(texts().filter(text => text === 'À vérifier')).toHaveLength(1);
  expect(texts().filter(text => text === 'Publiée')).toHaveLength(2);
  sheet.mockRestore();
});

it('une photo publiée donne accès à sa fiche publique ; l’alerte groupée ouvre les publiées', async () => {
  mockCaptures = contributionCaptures();
  mockStations.findDetail = publishedDetail;
  mockParams = { status: 'published' };
  const { ActionSheetIOS } = require('react-native');
  const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  sheet.mockClear();
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  const tiles = renderer.root.findAll(node => typeof node.props.onPress === 'function'
    && node.props.accessibilityHint === 'Ouvre les actions de cette photo');
  expect(tiles).toHaveLength(2);
  await act(async () => tiles[0].props.onPress());
  const [options, choose] = sheet.mock.calls[0];
  expect(options.options).toEqual(['Comparer avec la photo d’archive', 'Voir la fiche publique', 'Partager', 'Supprimer', 'Annuler']);
  await act(async () => choose(1));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: expect.stringMatching(/^public-/) } });
  sheet.mockRestore();
});

it('un dépôt incertain propose une vérification, jamais un envoi direct', async () => {
  mockCaptures = contributionCaptures();
  mockStations.findDetail = publishedDetail;
  mockParams = { status: 'uncertain' };
  const { ActionSheetIOS } = require('react-native');
  const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  sheet.mockClear();
  await act(async () => { renderer = create(<FieldbookScreen />); });
  await act(async () => {});
  const tile = pressable(node => node.props.accessibilityHint === 'Ouvre les actions de cette photo');
  await act(async () => tile.props.onPress());
  expect(sheet.mock.calls[0][0].options[1]).toBe('Vérifier le dépôt');
  expect(texts().some(text => text.includes('éviter un doublon'))).toBe(true);
  sheet.mockRestore();
});
