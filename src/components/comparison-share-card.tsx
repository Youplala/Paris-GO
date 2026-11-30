import { Image, type ImageSource } from 'expo-image';
import { useEffect, useRef, type Ref } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { Fonts, Palette } from '@/constants/theme';

/** Taille de rendu ; l'image exportée est agrandie à 1080 × 1350 (format 4:5 d'Instagram). */
export const SHARE_CARD_WIDTH = 360;
export const SHARE_CARD_HEIGHT = 450;
export const SHARE_EXPORT_SIZE = { width: 1080, height: 1350 } as const;

export type ComparisonShareCardProps = {
  ref?: Ref<ViewInstance>;
  title: string;
  before: ImageSource;
  after: ImageSource;
  beforeYear: number | string;
  afterYear: number | string;
  beforeCredit: string;
  afterCredit: string;
  /** Appelé une fois, quand les deux photos sont affichées (true) ou que l'une a échoué (false). */
  onReady?: (ok: boolean) => void;
};

function SharePhoto({
  source,
  year,
  credit,
  tone,
  onSettled,
}: {
  source: ImageSource;
  year: number | string;
  credit: string;
  tone: string;
  onSettled: (ok: boolean) => void;
}) {
  return (
    <View style={styles.photo}>
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={0}
        onLoad={() => onSettled(true)}
        onError={() => onSettled(false)}
      />
      <View style={[styles.year, { backgroundColor: tone }]}>
        <Text style={styles.yearText}>{year}</Text>
      </View>
      <View style={styles.credit}>
        <Text style={styles.creditText} numberOfLines={1}>
          {credit}
        </Text>
      </View>
    </View>
  );
}

/**
 * La carte avant/après qu'on partage : les deux photos occupent presque toute l'image, chacune
 * porte son année et son crédit ; une bande fine nomme le lieu et signe Paris GO.
 */
export function ComparisonShareCard({
  ref,
  title,
  before,
  after,
  beforeYear,
  afterYear,
  beforeCredit,
  afterCredit,
  onReady,
}: ComparisonShareCardProps) {
  const settled = useRef<{ before?: boolean; after?: boolean }>({});
  const reported = useRef(false);
  useEffect(() => {
    settled.current = {};
    reported.current = false;
  }, [before, after]);

  const settle = (key: 'before' | 'after', ok: boolean) => {
    settled.current[key] = ok;
    const { before: b, after: a } = settled.current;
    if (reported.current || b === undefined || a === undefined) return;
    reported.current = true;
    onReady?.(b && a);
  };

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <SharePhoto
        source={before}
        year={beforeYear}
        credit={beforeCredit}
        tone={Palette.copper}
        onSettled={(ok) => settle('before', ok)}
      />
      <View style={styles.gap} />
      <SharePhoto
        source={after}
        year={afterYear}
        credit={afterCredit}
        tone={Palette.parisBlue}
        onSettled={(ok) => settle('after', ok)}
      />
      <View style={styles.footer}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.signature}>Paris GO</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    backgroundColor: Palette.white,
  },
  photo: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: Palette.blueMist,
  },
  gap: {
    height: 3,
    backgroundColor: Palette.white,
  },
  year: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  yearText: {
    color: Palette.white,
    fontFamily: Fonts.display,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  credit: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: SHARE_CARD_WIDTH - 16,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(8, 17, 22, 0.55)',
  },
  creditText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontFamily: Fonts.sans,
    fontSize: 8.5,
    lineHeight: 11,
  },
  footer: {
    height: 40,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Palette.white,
  },
  title: {
    flex: 1,
    color: Palette.ink,
    fontFamily: Fonts.display,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '700',
  },
  signature: {
    color: Palette.copper,
    fontFamily: Fonts.display,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '900',
  },
});
