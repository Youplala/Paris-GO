import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type ImportSource = 'library' | 'files';

export type ImportedPhoto = {
  uri: string;
  /** Date de prise lue dans les métadonnées, en ISO, si la photo en porte une. */
  takenAt?: string;
};

/** Au-delà, l'image est réduite : le formulaire de l'Observatoire n'a pas besoin de plus. */
export const IMPORT_MAX_SIDE = 4096;
export const IMPORTABLE_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'];

/**
 * « 2024:05:12 14:03:22 » (EXIF, heure locale) → ISO. Seule la date est lue dans les
 * métadonnées : la position GPS n'est ni lue ni gardée.
 */
export function exifDateToIso(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

async function pick(source: ImportSource) {
  if (source === 'library') {
    // Le sélecteur du système : aucune autorisation d'accès à la photothèque n'est demandée.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      quality: 1,
      exif: true,
    });
    if (result.canceled || !result.assets[0]) return undefined;
    const asset = result.assets[0];
    const exif = asset.exif as Record<string, unknown> | null | undefined;
    return {
      uri: asset.uri,
      takenAt: exifDateToIso(exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime),
    };
  }
  const result = await DocumentPicker.getDocumentAsync({
    type: IMPORTABLE_TYPES,
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets[0]) return undefined;
  return { uri: result.assets[0].uri, takenAt: undefined };
}

/**
 * Ré-encode en JPEG : retire toutes les métadonnées (dont la position), convertit le HEIC et
 * réduit les très grandes images. C'est cette copie, et elle seule, que l'app garde.
 */
async function normalize(uri: string) {
  const first = await ImageManipulator.manipulate(uri).renderAsync();
  const longest = Math.max(first.width, first.height);
  const image = longest > IMPORT_MAX_SIDE
    ? await ImageManipulator.manipulate(first)
        .resize(first.width >= first.height ? { width: IMPORT_MAX_SIDE } : { height: IMPORT_MAX_SIDE })
        .renderAsync()
    : first;
  const saved = await image.saveAsync({ compress: 0.94, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Ouvre la photothèque ou les fichiers ; rien si l'utilisateur annule. */
export async function importPhoto(source: ImportSource): Promise<ImportedPhoto | undefined> {
  const picked = await pick(source);
  if (!picked) return undefined;
  return { uri: await normalize(picked.uri), takenAt: picked.takenAt };
}
