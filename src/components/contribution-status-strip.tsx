import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PUBLICATION_TONES } from '@/components/publication-status-pill';
import { SymbolView } from '@/components/symbol';
import { Fonts, Palette, Radius, Spacing } from '@/constants/theme';
import { publicationCountWord, type CapturePublicationStatus } from '@/services/official-publication';

type ContributionStatusStripProps = {
  items: readonly { status: CapturePublicationStatus; count: number; label: string }[];
  active?: CapturePublicationStatus;
  onSelect: (status: CapturePublicationStatus | undefined) => void;
};

/**
 * Les contributions en une seule ligne : une colonne par statut, le nombre en grand, le mot
 * dessous. Chaque colonne filtre la grille ; elle tient sur une ligne quel que soit le nombre.
 */
export function ContributionStatusStrip({ items, active, onSelect }: ContributionStatusStripProps) {
  return (
    <View style={styles.strip}>
      {items.map(({ status, count, label }, index) => {
        const selected = active === status;
        const tone = PUBLICATION_TONES[status];
        // « À contribuer » a un fond blanc : son accent (icône, surlignage) prend la couleur du texte.
        const accent = status === 'draft' ? tone.color : tone.background;
        return (
          <Pressable
            key={status}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            accessibilityHint={selected ? 'Affiche à nouveau toutes les photos' : 'Affiche seulement ces photos'}
            onPress={() => {
              void Haptics.selectionAsync();
              onSelect(selected ? undefined : status);
            }}
            style={({ pressed }) => [
              styles.cell,
              index > 0 && styles.separated,
              selected && { backgroundColor: `${accent}22` },
              pressed && styles.pressed,
            ]}>
            <View style={styles.countRow}>
              <SymbolView name={tone.icon} size={15} tintColor={status === 'received' ? Palette.ink : accent} />
              <Text style={styles.count}>{count}</Text>
            </View>
            <Text style={styles.word} numberOfLines={1}>{publicationCountWord(status, count)}</Text>
            {selected ? <View style={[styles.underline, { backgroundColor: accent }]} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', borderRadius: Radius.medium, overflow: 'hidden', backgroundColor: Palette.white },
  cell: { flex: 1, minHeight: 60, paddingVertical: Spacing.two, paddingHorizontal: Spacing.one, alignItems: 'center', justifyContent: 'center' },
  separated: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: Palette.line },
  pressed: { opacity: 0.7 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { color: Palette.ink, fontFamily: Fonts.display, fontWeight: '800', fontSize: 22, lineHeight: 26 },
  word: { color: Palette.inkSoft, fontFamily: Fonts.sans, fontWeight: '600', fontSize: 13, lineHeight: 17 },
  underline: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: 0, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
});
