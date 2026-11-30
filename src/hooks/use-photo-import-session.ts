import { useSyncExternalStore } from 'react';

import { photoImportSession } from '@/services/photo-import-session';

export function usePhotoImportSession() {
  return useSyncExternalStore(photoImportSession.subscribe, photoImportSession.getSnapshot);
}
