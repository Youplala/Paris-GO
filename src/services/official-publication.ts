import type { SavedCapture } from '@/services/fieldbook-store';

type PublishedPhoto = { id: string; hasRecapture: boolean; recaptureImage?: unknown };
export type CapturePublicationStatus = 'draft' | 'uncertain' | 'received' | 'published';

export function capturePublicationStatus(
  capture: Pick<SavedCapture, 'simulated' | 'officialSubmission' | 'officialSubmissionId'>,
  findPublished: (id: string) => PublishedPhoto | undefined,
): CapturePublicationStatus {
  if (capture.simulated) return 'draft';
  if (capture.officialSubmission === 'uncertain') return 'uncertain';
  if (capture.officialSubmission !== 'confirmed') return 'draft';
  const photo = capture.officialSubmissionId ? findPublished(capture.officialSubmissionId) : undefined;
  return photo?.id === capture.officialSubmissionId && photo?.hasRecapture && photo.recaptureImage
    ? 'published' : 'received';
}

export const PUBLICATION_LABELS: Record<CapturePublicationStatus, string> = {
  draft: 'À contribuer',
  uncertain: 'Dépôt à vérifier',
  received: 'Reçue · en attente de publication',
  published: 'Publiée sur l’Observatoire',
};

/** Vérifie uniquement les identifiants du relevé public ; aucune identité ni photo envoyée. */
export function createPublicationMonitor(dependencies: {
  list: () => Promise<SavedCapture[]>;
  markNotified: (capture: SavedCapture) => Promise<boolean>;
  notify: (captures: SavedCapture[]) => void;
}) {
  // Les chargements successifs (embarqué, cache, mise à jour) sont traités dans l'ordre.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    check(findPublished: (id: string) => PublishedPhoto | undefined) {
      const result = queue.then(async () => {
        const captures = await dependencies.list();
        const announced: SavedCapture[] = [];
        for (const capture of captures) {
          if (capture.officialPublicationNotified || capturePublicationStatus(capture, findPublished) !== 'published') continue;
          if (await dependencies.markNotified(capture)) announced.push(capture);
        }
        if (announced.length) dependencies.notify(announced);
      });
      queue = result.catch(() => undefined);
      return result;
    },
  };
}
