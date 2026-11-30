import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockParams = { id: 'test', uri: 'file:///test.jpg', captureId: 'capture-test', simulated: '1' };
const mockStored = { current: undefined };
const mockPersist = jest.fn(async () => undefined);
const mockInject = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ back() {}, replace() {} }) }));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [] }) }));
jest.mock('@/hooks/use-station-detail', () => ({ useStationDetail: () => ({ detail: undefined }) }));
jest.mock('@/hooks/use-user-location', () => ({ useUserLocation: () => ({ isPrecise: false, locate: jest.fn() }) }));
jest.mock('@/services/official-capture-authority', () => ({ isOfficialCaptureAuthorized: () => true }));
jest.mock('@/services/fieldbook', () => ({
  isSavedCaptureAuthorized: async () => true,
  getSavedCaptures: async () => [{ id: 'capture-test', imageUri: 'file:///test.jpg', officialSubmission: mockStored.current }],
  updateCapturePreparation: async () => undefined,
  updateCaptureOfficialSubmission: (...args) => mockPersist(...args),
}));
jest.mock('@/services/official-identity', () => ({ loadOfficialIdentity: async () => undefined }));
jest.mock('@/services/official-contribution-guide-storage', () => ({ shouldShowOfficialContributionGuide: async () => false }));
jest.mock('@/components/official-contribution-guide', () => ({ OfficialContributionGuide: () => null }));
jest.mock('@/components/official-identity-sheet', () => ({ OfficialIdentitySheet: () => null }));
jest.mock('@/services/official-submission', () => ({
  ...jest.requireActual('@/services/official-prefill'),
  OFFICIAL_SUBMISSION_FIXTURE_ENABLED: false,
  OBSERVATOIRE_CONTRIBUTION_URL: 'https://observatoire-photo.paris/elements/add',
}));
jest.mock('react-native-webview', () => {
  const { forwardRef, useImperativeHandle, createElement } = require('react');
  return { __esModule: true, default: forwardRef(function MockWebView(props, ref) {
    useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
    return createElement('mock-webview', props);
  }) };
});

const { OfficialSubmissionScreen } = require('@/screens/official-submission');
let renderer;
const web = () => renderer.root.findByType('mock-webview');
const text = () => renderer.root.findAllByType(Text).map(node => [].concat(node.props.children).join('')).join('\n');
const message = (value) => web().props.onMessage({ nativeEvent: { data: JSON.stringify(value) } });
beforeEach(() => { jest.useFakeTimers(); mockStored.current = undefined; mockPersist.mockClear(); mockInject.mockClear(); });
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); jest.useRealTimers(); });
async function mount() {
  await act(async () => { renderer = create(<OfficialSubmissionScreen />); });
  await act(async () => {});
}

it('ignore un succès ancien et montre une issue incertaine, sans bouton Réessayer, après HTTP 500', async () => {
  await mount();
  await act(async () => { message({ type: 'success' }); });
  expect(text()).not.toContain('Contribution reçue');
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  expect(text()).toContain('Envoi en cours');
  await act(async () => { web().props.onHttpError({ nativeEvent: { url: 'https://observatoire-photo.paris/elements/add', statusCode: 500 } }); });
  expect(text()).toContain('Confirmation non reçue');
  expect(text()).not.toContain('Le formulaire répond mal');
  expect(text()).not.toContain('Contribution reçue');
  expect(mockPersist).toHaveBeenCalledWith('capture-test', 'uncertain');
});

it('une redirection seule ne confirme rien ; seul son reçu confirme et ne reçoit pas de photos', async () => {
  await mount();
  const url = 'https://observatoire-photo.paris/map#/fiche/element/1test';
  await act(async () => { expect(web().props.onShouldStartLoadWithRequest({ url })).toBe(false); });
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  expect(web().props.onShouldStartLoadWithRequest({ url })).toBe(true);
  await act(async () => { web().props.onNavigationStateChange({ url, loading: false }); });
  expect(text()).not.toContain('Contribution reçue');
  mockInject.mockClear();
  await act(async () => { web().props.onLoadEnd({ nativeEvent: { url } }); });
  expect(mockInject.mock.calls.flat().join('')).toContain('.flash-message.success');
  expect(mockInject.mock.calls.flat().join('')).not.toContain('base64');
  await act(async () => { message({ type: 'success' }); });
  expect(text()).toContain('Contribution reçue');
  expect(mockPersist).toHaveBeenLastCalledWith('capture-test', 'confirmed', '1test');
});

it('reprend le résultat incertain du Carnet avant de monter un nouveau formulaire', async () => {
  mockStored.current = 'uncertain';
  await mount();
  expect(text()).toContain('Un envoi a déjà été tenté');
  expect(renderer.root.findAllByType('mock-webview')).toHaveLength(0);
});

it('un dépôt incertain vu chez l’Observatoire peut être marqué reçu, après confirmation', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockStored.current = 'uncertain';
  await mount();
  const arrived = renderer.root.findAll((node) => typeof node.props.onPress === 'function'
    && node.findAllByType(Text).some((t) => t.props.children === 'Elle est bien arrivée'))[0];
  await act(async () => arrived.props.onPress());
  expect(mockPersist).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls[0][2].find((button) => button.text === 'Oui, elle est arrivée').onPress());
  // Reçue sans identifiant public : « En attente de publication », sans suivi automatique.
  expect(mockPersist).toHaveBeenCalledWith('capture-test', 'confirmed');
  alert.mockRestore();
});

it('un délai de réponse ne réactive pas l’envoi et un reçu tardif peut toujours confirmer', async () => {
  await mount();
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  await act(async () => { jest.advanceTimersByTime(45_000); });
  expect(text()).toContain('Confirmation non reçue');
  expect(text()).not.toContain('Contribution reçue');
  const url = 'https://observatoire-photo.paris/map#/fiche/element/1test';
  await act(async () => { web().props.onNavigationStateChange({ url, loading: false }); });
  await act(async () => { message({ type: 'success' }); });
  expect(text()).toContain('Contribution reçue');
});
