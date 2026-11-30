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

/** Libellés affichés sur chaque photo du Carnet, de l'album et de la fiche. */
export const PUBLICATION_LABELS: Record<CapturePublicationStatus, string> = {
  draft: 'À contribuer',
  uncertain: 'Dépôt à vérifier',
  received: 'En attente de publication',
  published: 'Publiée',
};

/** Variante courte pour les vignettes de la grille, où la place manque. */
export const PUBLICATION_SHORT_LABELS: Record<CapturePublicationStatus, string> = {
  ...PUBLICATION_LABELS,
  received: 'En attente',
  uncertain: 'À vérifier',
};

/** Ordre de priorité : ce qui demande une action d'abord, les bonnes nouvelles ensuite. */
export const PUBLICATION_STATUS_ORDER: readonly CapturePublicationStatus[] = ['uncertain', 'published', 'received', 'draft'];

/** Le mot qui suit le nombre : « publiées », « en attente », « à vérifier ». */
export function publicationCountWord(status: CapturePublicationStatus, count: number) {
  switch (status) {
    case 'published': return count > 1 ? 'publiées' : 'publiée';
    case 'received': return 'en attente';
    case 'uncertain': return 'à vérifier';
    default: return 'à contribuer';
  }
}

/** « 1 publiée », « 10 en attente », « 2 à vérifier », « 3 à contribuer ». */
export function publicationCountLabel(status: CapturePublicationStatus, count: number) {
  return `${count} ${publicationCountWord(status, count)}`;
}

/** Compte les statuts des vraies photos ; les aperçus de démo n'ont pas de statut. */
export function countPublicationStatuses(
  captures: readonly Pick<SavedCapture, 'simulated' | 'officialSubmission' | 'officialSubmissionId'>[],
  findPublished: (id: string) => PublishedPhoto | undefined,
): Record<CapturePublicationStatus, number> {
  const counts: Record<CapturePublicationStatus, number> = { draft: 0, uncertain: 0, received: 0, published: 0 };
  for (const capture of captures) {
    if (capture.simulated) continue;
    counts[capturePublicationStatus(capture, findPublished)] += 1;
  }
  return counts;
}

/**
 * Les statuts de contribution présents, dans l'ordre de priorité. « À contribuer » n'y figure
 * que sur demande : sur une couverture de balade, ce n'est pas une nouvelle.
 */
export function contributionSummary(
  counts: Record<CapturePublicationStatus, number>,
  options: { includeDraft?: boolean } = {},
) {
  return PUBLICATION_STATUS_ORDER
    .filter((status) => (options.includeDraft || status !== 'draft') && counts[status] > 0)
    .map((status) => ({ status, count: counts[status], label: publicationCountLabel(status, counts[status]) }));
}

type AwaitingCounts = Pick<Record<CapturePublicationStatus, number>, 'draft' | 'uncertain'>;

/** Une photo à contribuer cesse d'être rappelée après une semaine : elle reste dans Mes photos. */
export const DRAFT_REMINDER_DAYS = 7;

/** Ce qui attend un geste de l'utilisateur : les photos à contribuer et les dépôts à vérifier. */
export function photosAwaitingAction(counts: AwaitingCounts) {
  return counts.draft + counts.uncertain;
}

/**
 * Ce que rappellent la pastille et l'accueil : tous les dépôts à vérifier (risque de doublon),
 * mais seulement les photos à contribuer de moins d'une semaine. Une photo qu'on ne veut pas
 * envoyer ne garde donc pas la pastille allumée pour toujours.
 */
export function countAwaitingAction(
  captures: readonly Pick<SavedCapture, 'simulated' | 'officialSubmission' | 'officialSubmissionId' | 'createdAt'>[],
  findPublished: (id: string) => PublishedPhoto | undefined,
  now = Date.now(),
): AwaitingCounts {
  const counts = { draft: 0, uncertain: 0 };
  const recent = now - DRAFT_REMINDER_DAYS * 24 * 60 * 60 * 1000;
  for (const capture of captures) {
    if (capture.simulated) continue;
    const status = capturePublicationStatus(capture, findPublished);
    if (status === 'uncertain') counts.uncertain += 1;
    else if (status === 'draft' && Date.parse(capture.createdAt) >= recent) counts.draft += 1;
  }
  return counts;
}

/** « 2 photos à contribuer · 1 dépôt à vérifier » : le rappel de l'accueil, vide s'il n'y a rien à faire. */
export function awaitingActionLabel(counts: AwaitingCounts) {
  const parts: string[] = [];
  if (counts.draft) parts.push(`${counts.draft} ${counts.draft > 1 ? 'photos' : 'photo'} à contribuer`);
  if (counts.uncertain) parts.push(`${counts.uncertain} ${counts.uncertain > 1 ? 'dépôts' : 'dépôt'} à vérifier`);
  return parts.join(' · ');
}

/**
 * Le rappel de l'accueil en deux lignes courtes : le plus urgent en titre (un dépôt à vérifier
 * passe avant les photos à contribuer), le reste en sous-titre.
 */
export function awaitingActionReminder(counts: AwaitingCounts) {
  const photos = `${counts.draft} ${counts.draft > 1 ? 'photos' : 'photo'} à contribuer`;
  if (counts.uncertain) {
    return {
      title: `${counts.uncertain} ${counts.uncertain > 1 ? 'dépôts' : 'dépôt'} à vérifier`,
      detail: counts.draft ? `Et ${photos}` : 'Avant tout nouvel envoi',
    };
  }
  return { title: photos, detail: 'Les envoyer à l’Observatoire' };
}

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
