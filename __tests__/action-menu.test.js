import React from 'react';
import { act, create } from 'react-test-renderer';
import { ActionSheetIOS, Platform, Text } from 'react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const { useActionMenu } = require('@/components/action-menu');

let api;
function Harness() {
  const menu = useActionMenu();
  React.useEffect(() => { api = menu; });
  return menu.element;
}

it('sur Android, toutes les actions restent accessibles, au-delà des trois boutons d’Alert', async () => {
  const original = Platform.OS;
  Platform.OS = 'android';
  const run = jest.fn();
  let renderer;
  await act(async () => { renderer = create(<Harness />); });
  await act(async () => api.open('Reprise', [
    { label: 'Comparer', run }, { label: 'Contribuer', run }, { label: 'Partager', run },
    { label: 'Supprimer', run, destructive: true },
  ], 'Le point est fourni au géocodeur dès l’ouverture.'));
  const labels = renderer.root.findAllByType(Text).map((node) => node.props.children);
  expect(labels).toEqual(['Reprise', 'Le point est fourni au géocodeur dès l’ouverture.', 'Comparer', 'Contribuer', 'Partager', 'Supprimer', 'Annuler']);
  const remove = renderer.root.findAll((node) => node.props.accessibilityRole === 'button'
    && node.findAllByType(Text).some((text) => text.props.children === 'Supprimer'))[0];
  await act(async () => remove.props.onPress());
  expect(run).toHaveBeenCalledTimes(1);
  expect(renderer.root.findAllByType(Text)).toHaveLength(0);
  Platform.OS = original;
  await act(async () => renderer.unmount());
});

it('sur iOS, le menu montre l’information préalable avant le choix de contribution', async () => {
  const original = Platform.OS;
  Platform.OS = 'ios';
  const show = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  const run = jest.fn();
  let renderer;
  try {
    await act(async () => { renderer = create(<Harness />); });
    await act(async () => api.open('Reprise', [{ label: 'Contribuer', run }], 'Le point est fourni au géocodeur dès l’ouverture.'));
    expect(show).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Le point est fourni au géocodeur dès l’ouverture.',
      options: ['Contribuer', 'Annuler'],
    }), expect.any(Function));
    expect(run).not.toHaveBeenCalled();
    await act(async () => renderer.unmount());
  } finally {
    show.mockRestore();
    Platform.OS = original;
  }
});
