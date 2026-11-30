import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { expect, it, jest } from '@jest/globals';

const mockPersist = jest.fn(async () => undefined);
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'test', uri: 'file:///test.jpg', captureId: 'capture-test', simulated: '0', imported: '1' }),
  useRouter: () => ({ back() {}, replace() {} }),
}));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [] }) }));
jest.mock('@/hooks/use-station-detail', () => ({ useStationDetail: () => ({ detail: undefined }) }));
jest.mock('@/hooks/use-user-location', () => ({ useUserLocation: () => ({ isPrecise: false, locate: jest.fn() }) }));
jest.mock('@/services/official-capture-authority', () => ({ isOfficialCaptureAuthorized: () => true }));
jest.mock('@/services/fieldbook', () => ({
  isSavedCaptureAuthorized: async () => true,
  getSavedCaptures: async () => [{ id: 'capture-test', imageUri: 'file:///test.jpg', imported: true }],
  updateCapturePreparation: async () => undefined,
  updateCaptureOfficialSubmission: (...args) => mockPersist(...args),
}));
jest.mock('@/services/official-identity', () => ({ loadOfficialIdentity: async () => undefined }));
jest.mock('@/services/official-contribution-guide-storage', () => ({ shouldShowOfficialContributionGuide: async () => false }));
jest.mock('@/components/official-contribution-guide', () => ({ OfficialContributionGuide: () => null }));
jest.mock('@/components/official-identity-sheet', () => ({ OfficialIdentitySheet: () => null }));
jest.mock('@/services/official-submission', () => ({
  ...jest.requireActual('@/services/official-prefill'),
  OFFICIAL_SUBMISSION_FIXTURE_ENABLED: true,
  OBSERVATOIRE_CONTRIBUTION_URL: 'https://observatoire-photo.paris/elements/add',
  prepareImagesForOfficialForm: async () => ({ files: {}, sources: {}, images: { current: { ready: false }, reference: { ready: false } } }),
}));
jest.mock('react-native-webview', () => {
  const { forwardRef, useImperativeHandle, createElement } = require('react');
  return { __esModule: true, default: forwardRef(function FixtureWebView(props, ref) {
    useImperativeHandle(ref, () => ({ injectJavaScript() {} }));
    return createElement('mock-webview', props);
  }) };
});

const { OfficialSubmissionScreen } = require('@/screens/official-submission');

it('une fixture locale ne crée aucun faux statut officiel pour une vraie photo importée', async () => {
  jest.useFakeTimers();
  let renderer;
  try {
    await act(async () => { renderer = create(<OfficialSubmissionScreen />); });
    await act(async () => {});
    const message = value => renderer.root.findByType('mock-webview').props.onMessage({ nativeEvent: { data: JSON.stringify(value) } });
    await act(async () => { message({ type: 'submission-started', documentId: '0' }); });
    expect(mockPersist).not.toHaveBeenCalled();
    await act(async () => { message({ type: 'success' }); });
    const text = renderer.root.findAllByType(Text).map(node => [].concat(node.props.children).join('')).join('\n');
    expect(text).toContain('Parcours validé');
    expect(mockPersist).not.toHaveBeenCalled();
  } finally {
    if (renderer) await act(async () => renderer.unmount());
    jest.useRealTimers();
  }
});
