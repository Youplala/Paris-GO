import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { isOfficialCaptureAuthorized } from '@/services/official-capture-authority';

import {
  createFieldbookStore,
  type CapturePreparation,
  type NewCapture,
  type SavedCapture,
} from '@/services/fieldbook-store';

export type { CapturePreparation, NewCapture, SavedCapture } from '@/services/fieldbook-store';

type MediaLibraryModule = typeof import('expo-media-library/legacy');

const CAPTURES_DIRECTORY = new Directory(Paths.document, 'reprise-captures');

function loadMediaLibrary(): MediaLibraryModule | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-media-library/legacy') as MediaLibraryModule;
  } catch {
    return undefined;
  }
}

function captureExtension(uri: string) {
  const extension = uri.match(/\.(jpe?g|png|heic|heif)(?:[?#]|$)/i)?.[1]?.toLowerCase();
  return extension ? `.${extension === 'jpeg' ? 'jpg' : extension}` : '.jpg';
}

const files = {
  async copyToDocuments(sourceUri: string, captureId: string) {
    CAPTURES_DIRECTORY.create({ idempotent: true, intermediates: true });
    const source = new File(sourceUri);
    const destination = new File(
      CAPTURES_DIRECTORY,
      `${captureId}${captureExtension(sourceUri)}`,
    );
    await source.copy(destination);
    return destination.uri;
  },
  async exists(uri: string) {
    return new File(uri).exists;
  },
  isManaged(uri: string) {
    try {
      const url = new URL(uri);
      if (url.protocol !== 'file:' || url.host || url.search || url.hash) return false;
      const canonical = new URL(decodeURIComponent(url.href));
      const directory = new URL(CAPTURES_DIRECTORY.uri);
      const root = `${directory.pathname.replace(/\/$/, '')}/`;
      const filename = canonical.pathname.slice(root.length);
      return canonical.pathname.startsWith(root) && Boolean(filename) && !filename.includes('/');
    } catch {
      return false;
    }
  },
  async remove(uri: string) {
    new File(uri).delete();
  },
};

const store = createFieldbookStore({ storage: AsyncStorage, files });

/**
 * Prévient les écrans qui restent montés (barre d'onglets, accueil) qu'une photo a été ajoutée,
 * modifiée ou supprimée : la pastille de « Mes photos » suit sans relire le stockage en boucle.
 */
const changeListeners = new Set<() => void>();

export function onCapturesChanged(listener: () => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function capturesChanged<T>(result: T) {
  for (const listener of changeListeners) {
    try {
      listener();
    } catch {
      // Un écran qui échoue à se rafraîchir ne doit pas faire échouer l'enregistrement.
    }
  }
  return result;
}

/**
 * Ajoute une copie facultative à Photos avec la permission add-only, sans lire la photothèque.
 *
 * `saveToLibraryAsync` plutôt que `createAssetAsync` : ce dernier relit l'asset créé
 * (`PHAsset.fetchAssets`), lecture qui exige l'accès complet. Depuis iOS 27, iOS tue l'app
 * (violation TCC, `NSPhotoLibraryUsageDescription` absente) au lieu de renvoyer un résultat vide.
 */
async function copyToLibrary(uri: string) {
  const MediaLibrary = loadMediaLibrary();
  if (!MediaLibrary) return false;

  const permission = await MediaLibrary.requestPermissionsAsync(true, []);
  if (!permission.granted) return false;

  await MediaLibrary.saveToLibraryAsync(uri);
  return true;
}

/**
 * Enregistre des images générées par l'app (les pages d'un album) dans Photos, avec la même
 * permission add-only que les reprises. Renvoie le nombre d'images enregistrées.
 */
export async function saveImagesToLibrary(uris: readonly string[]) {
  const MediaLibrary = loadMediaLibrary();
  if (!MediaLibrary) return 0;

  const permission = await MediaLibrary.requestPermissionsAsync(true, []);
  if (!permission.granted) return 0;

  let saved = 0;
  for (const uri of uris) {
    await MediaLibrary.saveToLibraryAsync(uri);
    saved += 1;
  }
  return saved;
}

export type CaptureSaveOutcome = {
  capture: SavedCapture;
  savedToLibrary: boolean;
};

export async function getSavedCaptures() {
  return store.list();
}

export async function isSavedCaptureAuthorized(captureId: string, stationId: string, uri: string) {
  return store.authorizeCapture(captureId, stationId, uri);
}

/**
 * Écrit d'abord une copie privée durable dans Documents. Photos reste une copie facultative :
 * un refus de permission ne peut donc plus fragiliser le brouillon.
 *
 * `library: false` enregistre sans toucher à Photos : l'écran de revue garde la photo dès son
 * arrivée, puis demande la copie Photos une fois l'animation terminée (`addCaptureToLibrary`).
 */
export async function saveCapture(
  capture: NewCapture,
  options: { library?: boolean } = {},
): Promise<CaptureSaveOutcome> {
  // La copie durable ne doit pas transformer une URI de deep link arbitraire en autorisation.
  if (!capture.simulated && (!capture.imageUri ||
    !isOfficialCaptureAuthorized(capture.stationId, capture.imageUri))) {
    throw new Error('CAPTURE_NOT_AUTHORIZED');
  }
  const saved = capturesChanged(await store.save(capture));
  if (options.library === false) return { capture: saved, savedToLibrary: false };
  return addCaptureToLibrary(saved);
}

/** Copie facultative dans Photos d'une photo déjà gardée dans l'app. */
export async function addCaptureToLibrary(saved: SavedCapture): Promise<CaptureSaveOutcome> {
  let savedToLibrary = false;
  if (saved.imageUri && !saved.simulated) {
    try {
      savedToLibrary = await copyToLibrary(saved.imageUri);
    } catch {
      // Le brouillon Documents est déjà durable et reste la source de vérité.
    }
  }

  if (!savedToLibrary) return { capture: saved, savedToLibrary };
  const updated =
    (await store.update(saved.id, {
      preparation: { ...saved.preparation, current: { ready: true } },
    })) ?? saved;
  return { capture: capturesChanged(updated), savedToLibrary };
}

export async function updateCapturePreparation(id: string, preparation: CapturePreparation) {
  return capturesChanged(await store.update(id, { preparation }));
}

export async function updateCaptureOfficialSubmission(id: string, officialSubmission: SavedCapture['officialSubmission'], officialSubmissionId?: string) {
  return capturesChanged(await store.update(id, {
    officialSubmission,
    ...(officialSubmission === 'confirmed'
      ? officialSubmissionId ? { officialSubmissionId } : {}
      : { officialSubmissionId: undefined, officialPublicationNotified: false }),
  }));
}

export async function markCapturePublicationNotified(capture: SavedCapture) {
  if (!capture.officialSubmissionId) return false;
  return Boolean(await store.update(capture.id, { officialPublicationNotified: true }, capture.officialSubmissionId));
}

export async function deleteCapture(id: string) {
  return capturesChanged(await store.remove(id));
}
