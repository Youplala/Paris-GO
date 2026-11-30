import React from 'react';
import { act, create } from 'react-test-renderer';
import { Alert, AppState } from 'react-native';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockRouter = { push: mockPush, navigate: mockNavigate };
const mockContext = { findDetail: () => undefined };
let mockCaptures;
const mockMark = jest.fn(async capture => { capture.officialPublicationNotified = true; return true; });
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/providers/stations-provider', () => ({ useStations: () => mockContext }));
jest.mock('@/services/fieldbook', () => ({
  getSavedCaptures: async () => mockCaptures,
  markCapturePublicationNotified: (...args) => mockMark(...args),
}));
const { PublicationNotifier } = require('@/components/publication-notifier');
let renderer;
let foreground;
let alert;
beforeEach(() => {
  mockCaptures = [{ id: 'local', officialSubmission: 'confirmed', officialSubmissionId: 'official-1' }];
  mockContext.findDetail = () => undefined;
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, callback) => {
    foreground = callback;
    return { remove: jest.fn() };
  });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  jest.restoreAllMocks(); mockPush.mockClear(); mockNavigate.mockClear(); mockMark.mockClear();
});

it('le relevé actualisé déclenche une alerte ouvrant la bonne fiche, une seule fois', async () => {
  await act(async () => { renderer = create(<PublicationNotifier />); });
  expect(alert).not.toHaveBeenCalled();
  mockContext.findDetail = id => ({ id, hasRecapture: true, recaptureImage: 'public.jpg' });
  await act(async () => renderer.update(<PublicationNotifier />));
  expect(alert).toHaveBeenCalledTimes(1);
  const buttons = alert.mock.calls[0][2];
  buttons.find(button => button.text === 'Voir ma photo').onPress();
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'official-1' } });
  await act(async () => foreground('active'));
  expect(alert).toHaveBeenCalledTimes(1);
});

it('un retour au premier plan vérifie aussi le relevé déjà chargé', async () => {
  AppState.currentState = 'background';
  mockContext.findDetail = id => ({ id, hasRecapture: true, recaptureImage: 'public.jpg' });
  await act(async () => { renderer = create(<PublicationNotifier />); });
  expect(alert).not.toHaveBeenCalled();
  AppState.currentState = 'active';
  await act(async () => foreground('active'));
  expect(alert).toHaveBeenCalledTimes(1);
});

it('plusieurs publications simultanées : une seule alerte, qui ouvre Mes photos filtré sur les publiées', async () => {
  mockCaptures = Array.from({ length: 3 }, (_, index) => ({ id: `local-${index}`, officialSubmission: 'confirmed', officialSubmissionId: `official-${index}` }))
    .concat([{ id: 'attente', officialSubmission: 'confirmed', officialSubmissionId: 'pending' }]);
  mockContext.findDetail = id => id.startsWith('official-') ? { id, hasRecapture: true, recaptureImage: 'public.jpg' } : undefined;
  await act(async () => { renderer = create(<PublicationNotifier />); });
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.calls[0][0]).toBe('Vos photos sont publiées !');
  expect(alert.mock.calls[0][1]).toContain('3 de vos contributions');
  alert.mock.calls[0][2].find(button => button.text === 'Voir mes photos').onPress();
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/photos', params: { status: 'published' } });
  await act(async () => foreground('active'));
  expect(alert).toHaveBeenCalledTimes(1);
});
