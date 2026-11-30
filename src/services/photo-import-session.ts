import AsyncStorage from '@react-native-async-storage/async-storage';

import { importPhoto, type ImportedPhoto, type ImportSource } from '@/services/photo-import';

export const IMPORT_INTENT_KEY = 'reprise:photo-import-intent:v1';
export const IMPORT_INTENT_TTL_MS = 24 * 60 * 60 * 1000;

type ImportContext = { stationId: string; frameIndex: number; referenceUri?: string };
type ImportIntent = Omit<ImportContext, 'referenceUri'> & {
  version: 1;
  startedAt: number;
  source: ImportSource;
};
type Navigation =
  | { phase: 'ready'; intent: ImportIntent; context: ImportContext; photo: ImportedPhoto }
  | { phase: 'interrupted' | 'failed'; intent: ImportIntent };
type State = { phase: 'idle' } | { phase: 'picking'; intent: ImportIntent } | Navigation;
type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'>;

function parseIntent(raw: string, now: number): ImportIntent | undefined {
  try {
    if (raw.length > 1024) return;
    const value = JSON.parse(raw);
    if (!value || Object.keys(value).sort().join(',') !== 'frameIndex,source,startedAt,stationId,version'
      || value.version !== 1 || !Number.isFinite(value.startedAt)
      || value.startedAt > now || now - value.startedAt > IMPORT_INTENT_TTL_MS
      || typeof value.stationId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/.test(value.stationId)
      || !Number.isInteger(value.frameIndex) || value.frameIndex < 0 || value.frameIndex > 10000
      || (value.source !== 'files' && value.source !== 'library')) return;
    return value;
  } catch { return; }
}

/**
 * La promesse reste au niveau du processus, pas du viseur : un remontage React ne perd pas son
 * résultat. Le disque ne porte AUCUN fichier/URI ni autorisation, seulement l'intention de choix.
 * DocumentPicker SDK 58 n'a pas de résultat différé après mort du processus : on propose alors
 * un nouveau choix explicite. Aucun enregistrement ni dépôt n'est effectué ici.
 */
export function createPhotoImportSession({ storage, pick, now = Date.now }: {
  storage: Storage;
  pick: typeof importPhoto;
  now?: () => number;
}) {
  let state: State = { phase: 'idle' };
  let initialization: Promise<void> | undefined;
  let running = false;
  const listeners = new Set<() => void>();
  const publish = (next: State) => {
    state = next;
    listeners.forEach(listener => listener());
  };
  const clearIntent = () => storage.removeItem(IMPORT_INTENT_KEY).catch(() => undefined);
  const initialize = () => {
    initialization ??= (async () => {
      try {
        const raw = await storage.getItem(IMPORT_INTENT_KEY);
        if (!raw) return;
        const intent = parseIntent(raw, now());
        if (intent) publish({ phase: 'interrupted', intent });
        else await clearIntent();
      } catch {
        // Le stockage indisponible ne doit jamais bloquer le démarrage de l'application.
      }
    })();
    return initialization;
  };
  return {
    initialize,
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async dismissRecovery() {
      if (!running && state.phase !== 'ready') await clearIntent();
    },
    async start(source: ImportSource, context: ImportContext) {
      if (running || state.phase === 'ready') return;
      running = true;
      await initialize();
      const intent: ImportIntent = {
        version: 1, startedAt: now(), source,
        stationId: context.stationId, frameIndex: context.frameIndex,
      };
      publish({ phase: 'picking', intent });
      try {
        await storage.setItem(IMPORT_INTENT_KEY, JSON.stringify(intent));
        const photo = await pick(source);
        await clearIntent();
        publish(photo ? { phase: 'ready', intent, context, photo } : { phase: 'idle' });
      } catch {
        await clearIntent();
        publish({ phase: 'failed', intent });
      } finally {
        running = false;
      }
    },
    takeNavigation(): Navigation | undefined {
      if (state.phase === 'idle' || state.phase === 'picking') return;
      const event = state;
      // Consommation atomique avant navigation : ni remontage, ni double notification ne la rejoue.
      publish({ phase: 'idle' });
      return event;
    },
  };
}

export const photoImportSession = createPhotoImportSession({ storage: AsyncStorage, pick: importPhoto });
