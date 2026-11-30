import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

const mockParams = { id: 'test', uri: 'file:///test.jpg', captureId: 'capture-test', simulated: '1' };
const mockStored = { current: undefined };
const mockPersist = jest.fn(async () => undefined);
const mockInject = jest.fn();
jest.mock('@/services/official-submission-lifecycle', () => {
  const actual = jest.requireActual('@/services/official-submission-lifecycle');
  return { ...actual, buildOfficialSubmissionLifecycleScript: jest.fn(actual.buildOfficialSubmissionLifecycleScript) };
});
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
const { buildOfficialSubmissionLifecycleScript: lifecycle } = require('@/services/official-submission-lifecycle');
let renderer;
const web = () => renderer.root.findByType('mock-webview');
const text = () => renderer.root.findAllByType(Text).map(node => [].concat(node.props.children).join('')).join('\n');
const message = (value) => web().props.onMessage({ nativeEvent: { data: JSON.stringify(value) } });
beforeEach(() => { jest.useFakeTimers(); mockStored.current = undefined; mockPersist.mockReset().mockResolvedValue(undefined); mockInject.mockClear(); lifecycle.mockClear(); });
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

it('autorise le premier POST puis verrouille le formulaire renvoyé avec une erreur 500', async () => {
  await mount();
  expect(web().props.injectedJavaScriptBeforeContentLoaded).not.toContain('const payload =');
  expect(web().props.injectedJavaScriptBeforeContentLoaded).not.toContain('base64');
  const url = 'https://observatoire-photo.paris/elements/add';
  const post = () => web().props.onShouldStartLoadWithRequest({ url, navigationType: 'formsubmit', isTopFrame: true });
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  await act(async () => { expect(post()).toBe(true); });
  await act(async () => { expect(post()).toBe(false); });
  await act(async () => { web().props.onLoadStart({ nativeEvent: { url } }); });
  await act(async () => { web().props.onHttpError({ nativeEvent: { url, statusCode: 500 } }); });
  await act(async () => { web().props.onLoadEnd({ nativeEvent: { url } }); });
  expect(text()).toContain('Confirmation non reçue');
  expect(lifecycle).toHaveBeenLastCalledWith('1', true);
  await act(async () => { expect(post()).toBe(false); });
  // Une erreur dans ce nouveau formulaire ne suffit pas à autoriser un second dépôt.
  mockPersist.mockClear();
  await act(async () => { message({ type: 'form-error', message: 'Erreur du formulaire renvoyé' }); });
  expect(text()).toContain('Confirmation non reçue');
  expect(mockPersist).not.toHaveBeenCalled();
  // La WebView reste montée : un vrai reçu tardif est encore autorisé et inspecté.
  const receipt = 'https://observatoire-photo.paris/map#/fiche/element/late-receipt';
  expect(web().props.onShouldStartLoadWithRequest({ url: receipt, navigationType: 'formsubmit' })).toBe(true);
  await act(async () => { web().props.onNavigationStateChange({ url: receipt, loading: false }); });
  await act(async () => { message({ type: 'success' }); });
  expect(text()).toContain('Contribution reçue');
});

it('garde le premier POST si sa navigation arrive avant le message du bridge', async () => {
  await mount();
  const request = { url: 'https://observatoire-photo.paris/elements/add', navigationType: 'formsubmit' };
  await act(async () => { expect(web().props.onShouldStartLoadWithRequest(request)).toBe(true); });
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  expect(mockPersist).toHaveBeenCalledTimes(1);
  await act(async () => { expect(web().props.onShouldStartLoadWithRequest(request)).toBe(false); });
});

it('un nouveau POST n’est permis qu’après la confirmation native de reprise', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await mount();
    const url = 'https://observatoire-photo.paris/elements/add';
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    await act(async () => { web().props.onHttpError({ nativeEvent: { url, statusCode: 500 } }); });
    expect(web().props.onShouldStartLoadWithRequest({ url, navigationType: 'formsubmit' })).toBe(false);
    const retry = renderer.root.findAll(node => typeof node.props.onPress === 'function'
      && node.findAllByType(Text).some(t => t.props.children === 'Recommencer après vérification'))[0];
    expect(retry).toBeDefined();
    await act(async () => { retry.props.onPress(); });
    expect(text()).toContain('Confirmation non reçue');
    await act(async () => { await alert.mock.calls[0][2].find(button => button.text === 'J’ai vérifié : recommencer').onPress(); });
    expect(text()).not.toContain('Confirmation non reçue');
    expect(web().props.onShouldStartLoadWithRequest({ url, navigationType: 'formsubmit' })).toBe(true);
  } finally { alert.mockRestore(); }
});

it('garde les deux photos jointes et ignore files-error après le départ effectif', async () => {
  await mount();
  const ready = { type: 'files-ready', count: 2, files: ['reference', 'current'], preparationId: '1', documentId: '0' };
  const error = { type: 'files-error', message: 'L’uploader officiel a changé.', preparationId: '1', documentId: '0' };
  const thumbs = () => renderer.root.findAll(node => ['1970', '2026'].includes(node.props.label) && typeof node.props.state === 'string').map(node => node.props.state);
  await act(async () => { message(ready); });
  expect(thumbs()).toEqual(['attached', 'attached']);
  await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
  await act(async () => { message(error); });
  expect(text()).not.toContain(error.message);
  expect(text()).toContain('Envoi en cours');
  expect(thumbs()).toEqual(['attached', 'attached']);
  await act(async () => { jest.advanceTimersByTime(45_000); message(error); });
  expect(text()).toContain('Confirmation non reçue');
  expect(text()).not.toContain(error.message);
  expect(text()).not.toContain('Contribution reçue');
});

it('affiche la vraie erreur fichiers avant tentative et la vérifie de nouveau après reprise confirmée', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await mount();
    const error = { type: 'files-error', message: 'Contrat fichiers invalide avant envoi', preparationId: '1', documentId: '0' };
    await act(async () => { message({ ...error, documentId: 'ancien' }); });
    expect(text()).not.toContain(error.message);
    await act(async () => { message(error); });
    expect(text()).toContain(error.message);
    await act(async () => { message({ type: 'files-ready', count: 2, files: ['reference', 'current'], preparationId: '1', documentId: '0' }); });
    expect(text()).not.toContain(error.message);
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    await act(async () => { web().props.onHttpError({ nativeEvent: { url: 'https://observatoire-photo.paris/elements/add', statusCode: 500 } }); });
    const retry = renderer.root.findAll(node => typeof node.props.onPress === 'function'
      && node.findAllByType(Text).some(t => t.props.children === 'Recommencer après vérification'))[0];
    await act(async () => { retry.props.onPress(); });
    await act(async () => { await alert.mock.calls[0][2].find(button => button.text === 'J’ai vérifié : recommencer').onPress(); });
    await act(async () => { web().props.onLoadStart({ nativeEvent: { url: 'https://observatoire-photo.paris/elements/add' } }); });
    await act(async () => { message({ ...error, documentId: '1' }); });
    expect(text()).toContain(error.message);
    expect(text()).not.toContain('Contribution reçue');
  } finally { alert.mockRestore(); }
});

it('un reçu reconnu pendant le dialogue annule la reprise avant toute écriture d’effacement', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await mount();
    const url = 'https://observatoire-photo.paris/elements/add';
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    await act(async () => { web().props.onHttpError({ nativeEvent: { url, statusCode: 500 } }); });
    const retry = renderer.root.findAll(node => typeof node.props.onPress === 'function'
      && node.findAllByType(Text).some(t => t.props.children === 'Recommencer après vérification'))[0];
    await act(async () => { retry.props.onPress(); });
    const confirm = alert.mock.calls[0][2].find(button => button.text === 'J’ai vérifié : recommencer').onPress;
    await act(async () => { web().props.onNavigationStateChange({ url: 'https://observatoire-photo.paris/map#/fiche/element/receipt-dialog', loading: false }); });
    await act(async () => { message({ type: 'success' }); });
    await act(async () => { await confirm(); });
    expect(text()).toContain('Contribution reçue');
    expect(renderer.root.findAllByType('mock-webview')).toHaveLength(0);
    expect(mockPersist).not.toHaveBeenCalledWith('capture-test', undefined);
    expect(mockPersist).toHaveBeenLastCalledWith('capture-test', 'confirmed', 'receipt-dialog');
  } finally { alert.mockRestore(); }
});

it('un reçu pendant une écriture lente garde son identifiant et annule la réouverture après l’await', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let release;
  const slowWrite = new Promise(resolve => { release = resolve; });
  let writes = Promise.resolve();
  let stored;
  mockPersist.mockImplementation((_id, status, receiptId) => {
    const pending = writes.then(async () => {
      if (status === undefined) await slowWrite;
      stored = { status, receiptId };
    });
    writes = pending;
    return pending;
  });
  try {
    await mount();
    const url = 'https://observatoire-photo.paris/elements/add';
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    await act(async () => { web().props.onHttpError({ nativeEvent: { url, statusCode: 500 } }); });
    const retry = renderer.root.findAll(node => typeof node.props.onPress === 'function'
      && node.findAllByType(Text).some(t => t.props.children === 'Recommencer après vérification'))[0];
    await act(async () => { retry.props.onPress(); });
    let retrying;
    await act(async () => { retrying = alert.mock.calls[0][2].find(button => button.text === 'J’ai vérifié : recommencer').onPress(); });
    await act(async () => { web().props.onNavigationStateChange({ url: 'https://observatoire-photo.paris/map#/fiche/element/receipt-slow', loading: false }); });
    await act(async () => { message({ type: 'success' }); });
    expect(text()).toContain('Contribution reçue');
    await act(async () => { release(); await retrying; await writes; });
    expect(text()).toContain('Contribution reçue');
    expect(renderer.root.findAllByType('mock-webview')).toHaveLength(0);
    expect(stored).toEqual({ status: 'confirmed', receiptId: 'receipt-slow' });
  } finally { release(); alert.mockRestore(); }
});

it('un échec d’effacement laisse l’issue incertaine et le second POST bloqué', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    await mount();
    const url = 'https://observatoire-photo.paris/elements/add';
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    await act(async () => { web().props.onHttpError({ nativeEvent: { url, statusCode: 500 } }); });
    const retry = renderer.root.findAll(node => typeof node.props.onPress === 'function'
      && node.findAllByType(Text).some(t => t.props.children === 'Recommencer après vérification'))[0];
    await act(async () => { retry.props.onPress(); });
    mockPersist.mockRejectedValueOnce(new Error('synthetic storage failure'));
    await act(async () => { await alert.mock.calls[0][2].find(button => button.text === 'J’ai vérifié : recommencer').onPress(); });
    expect(text()).toContain('Confirmation non reçue');
    expect(text()).toContain('La tentative précédente n’a pas pu être mise à jour');
    expect(web().props.onShouldStartLoadWithRequest({ url, navigationType: 'formsubmit' })).toBe(false);
  } finally { alert.mockRestore(); }
});
