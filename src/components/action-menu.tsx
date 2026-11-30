import { useCallback, useState } from 'react';
import { ActionSheetIOS, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, HitSize, Palette, Radius, Spacing, Typography } from '@/constants/theme';

export type MenuAction = { label: string; run: () => void; destructive?: boolean };
type OpenMenu = { title?: string; actions: MenuAction[]; message?: string };

/**
 * Menu d'actions : la feuille native sur iOS, une feuille du bas équivalente sur Android, où
 * `Alert.alert` n'affiche que trois boutons (« Supprimer » et « Annuler » y disparaissaient).
 */
export function useActionMenu() {
  const [menu, setMenu] = useState<OpenMenu>();
  const insets = useSafeAreaInsets();

  const open = useCallback((title: string | undefined, actions: MenuAction[], message?: string) => {
    if (Platform.OS === 'ios') {
      const destructive = actions.findIndex((action) => action.destructive);
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title,
          message,
          options: [...actions.map((action) => action.label), 'Annuler'],
          ...(destructive >= 0 ? { destructiveButtonIndex: destructive } : {}),
          cancelButtonIndex: actions.length,
        },
        (index) => actions[index]?.run(),
      );
      return;
    }
    setMenu({ title, actions, message });
  }, []);

  const close = () => setMenu(undefined);
  const element = (
    <Modal animationType="slide" transparent visible={Boolean(menu)} onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Fermer le menu" onPress={close} style={styles.backdrop} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.two }]}>
        {menu?.title ? <Text style={styles.title} numberOfLines={2}>{menu.title}</Text> : null}
        {menu?.message ? <Text style={styles.message}>{menu.message}</Text> : null}
        {menu?.actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            onPress={() => {
              close();
              action.run();
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={[styles.label, action.destructive && styles.destructive]}>{action.label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={close} style={({ pressed }) => [styles.row, styles.cancel, pressed && styles.pressed]}>
          <Text style={[styles.label, styles.cancelLabel]}>Annuler</Text>
        </Pressable>
      </View>
    </Modal>
  );

  return { open, element };
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8, 17, 22, 0.45)' },
  sheet: { paddingTop: Spacing.two, paddingHorizontal: Spacing.three, borderTopLeftRadius: Radius.large, borderTopRightRadius: Radius.large, backgroundColor: Palette.fog },
  title: { ...Typography.caption, paddingVertical: Spacing.two, color: Palette.inkSoft, fontFamily: Fonts.sans, fontWeight: '700', textAlign: 'center' },
  message: { ...Typography.caption, paddingBottom: Spacing.two, color: Palette.inkSoft, textAlign: 'center' },
  row: { minHeight: HitSize + 4, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Palette.line },
  pressed: { opacity: 0.6 },
  label: { ...Typography.body, color: Palette.ink, fontFamily: Fonts.sans, fontWeight: '600', textAlign: 'center' },
  destructive: { color: Palette.danger },
  cancel: { marginTop: Spacing.one },
  cancelLabel: { color: Palette.parisBlue, fontWeight: '800' },
});
