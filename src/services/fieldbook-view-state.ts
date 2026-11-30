import type { SavedCapture } from '@/services/fieldbook-store';

export type FieldbookViewState =
  | { kind: 'empty'; title: string; description: string }
  | { kind: 'filled'; count: number; captures: SavedCapture[] };

export function getFieldbookViewState(captures: SavedCapture[]): FieldbookViewState {
  if (captures.length === 0) {
    return {
      kind: 'empty',
      title: 'Pas encore de photo',
      description: 'Refaites une photo de 1970 : elle s’ajoute ici toute seule, prête à être envoyée à l’Observatoire.',
    };
  }
  return { kind: 'filled', count: captures.length, captures };
}
