import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { SymbolView, type SFSymbolName } from '@/components/symbol';
import { Fonts, Palette, Radius } from '@/constants/theme';
import { PUBLICATION_LABELS, PUBLICATION_SHORT_LABELS, type CapturePublicationStatus } from '@/services/official-publication';

/** Une couleur et une icône par statut, identiques sur la grille, l'album et la fiche. */
export const PUBLICATION_TONES: Record<CapturePublicationStatus, { icon: SFSymbolName; background: string; color: string }> = {
  draft: { icon: 'paperplane', background: 'rgba(255, 255, 255, 0.94)', color: Palette.parisBlue },
  received: { icon: 'clock.fill', background: Palette.brass, color: Palette.ink },
  published: { icon: 'checkmark.seal.fill', background: Palette.lichenDeep, color: Palette.white },
  uncertain: { icon: 'exclamationmark.circle.fill', background: Palette.go, color: Palette.white },
};

type PublicationStatusPillProps = {
  status: CapturePublicationStatus;
  /** Remplace le libellé, par exemple « 10 en attente » sur une couverture de balade. */
  label?: string;
  size?: 'small' | 'regular';
  /** Libellé court (« En attente ») pour une vignette étroite ; le libellé complet reste lu à voix haute. */
  short?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Le statut de contribution posé sur la photo elle-même, plutôt que dans une liste à part. */
export function PublicationStatusPill({ status, label, size = 'small', short = false, style }: PublicationStatusPillProps) {
  const tone = PUBLICATION_TONES[status];
  const small = size === 'small';
  return (
    <View
      accessibilityLabel={`Statut : ${label ?? PUBLICATION_LABELS[status]}`}
      style={[styles.pill, small ? styles.small : styles.regular, { backgroundColor: tone.background }, style]}>
      <SymbolView name={tone.icon} size={small ? 11 : 14} tintColor={tone.color} />
      <Text numberOfLines={1} style={[styles.text, small ? styles.textSmall : styles.textRegular, { color: tone.color }]}>
        {label ?? (short ? PUBLICATION_SHORT_LABELS : PUBLICATION_LABELS)[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: Radius.pill, maxWidth: '100%' },
  small: { gap: 4, paddingHorizontal: 7, paddingVertical: 3 },
  regular: { gap: 6, paddingHorizontal: 10, paddingVertical: 5 },
  text: { flexShrink: 1, fontFamily: Fonts.sans, fontWeight: '800' },
  textSmall: { fontSize: 12, lineHeight: 15 },
  textRegular: { fontSize: 14, lineHeight: 18 },
});
