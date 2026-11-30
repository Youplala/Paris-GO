import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View, type ViewInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  ComparisonShareCard,
  SHARE_EXPORT_SIZE,
  type ComparisonShareCardProps,
} from '@/components/comparison-share-card';
import { shareReprise } from '@/services/share-reprise';

export type ComparisonShareRequest = Omit<ComparisonShareCardProps, 'ref' | 'onReady'> & {
  /** Le texte et le lien qui accompagnent l'image. */
  message: string;
  /** Si la carte ne peut pas être composée : la photo à envoyer seule (avec le texte). */
  fallbackImageUri?: string;
};

const READY_TIMEOUT_MS = 8000;

/**
 * Compose la carte avant/après hors de l'écran, l'enregistre en image puis ouvre la feuille de
 * partage avec l'image, le texte et le lien : un seul geste, aucun choix à faire.
 */
export function useComparisonShare() {
  const cardRef = useRef<ViewInstance>(null);
  const resolveReady = useRef<((ok: boolean) => void) | null>(null);
  const busy = useRef(false);
  const [request, setRequest] = useState<ComparisonShareRequest | null>(null);
  const [sharing, setSharing] = useState(false);

  const share = useCallback(async (next: ComparisonShareRequest) => {
    if (busy.current) return;
    busy.current = true;
    setSharing(true);
    try {
      const ready = new Promise<boolean>((resolve) => {
        resolveReady.current = resolve;
        setTimeout(() => resolve(false), READY_TIMEOUT_MS);
      });
      setRequest(next);
      const loaded = await ready;
      // Une image de plus pour que les photos soient peintes avant la capture.
      await new Promise((resolve) => setTimeout(resolve, 150));
      let imageUri = next.fallbackImageUri;
      if (loaded && cardRef.current) {
        try {
          imageUri = await captureRef(cardRef, {
            format: 'jpg',
            quality: 0.9,
            result: 'tmpfile',
            // view-shot compte en points : on vise 1080 × 1350 pixels quel que soit l'écran.
            width: SHARE_EXPORT_SIZE.width / PixelRatio.get(),
            height: SHARE_EXPORT_SIZE.height / PixelRatio.get(),
          });
        } catch {
          imageUri = next.fallbackImageUri;
        }
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await shareReprise({ title: next.title, message: next.message, imageUri, mimeType: 'image/jpeg' });
    } finally {
      resolveReady.current = null;
      setRequest(null);
      setSharing(false);
      busy.current = false;
    }
  }, []);

  const { message: _message, fallbackImageUri: _fallback, ...cardProps } = request ?? ({} as ComparisonShareRequest);
  const card = request ? (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.host}>
      <ComparisonShareCard
        {...cardProps}
        ref={cardRef}
        onReady={(ok) => resolveReady.current?.(ok)}
      />
    </View>
  ) : null;

  return { share, sharing, card };
}

const styles = StyleSheet.create({
  // Hors de l'écran, mais rendue : la capture a besoin d'une vue réellement dessinée.
  host: {
    position: 'absolute',
    top: 0,
    left: -4000,
  },
});
