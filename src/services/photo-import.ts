import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { exifCoordinate, exifDateToIso, readJpegExif, type ExifCoordinate, type ExifSummary } from '@/utils/exif';

export { exifDateToIso };

export type ImportSource = 'library' | 'files';

export type ImportedPhoto = {
  uri: string;
  /** Date de prise lue dans les métadonnées, en ISO, si la photo en porte une. */
  takenAt?: string;
  /** Lieu de la prise de vue (GPS de la photo), pour placer le point du dépôt sans le chercher. */
  coordinate?: ExifCoordinate;
};

/** Au-delà, l'image est réduite : le formulaire de l'Observatoire n'a pas besoin de plus. */
export const IMPORT_MAX_SIDE = 4096;
export const IMPORTABLE_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'];

/** Les 256 premiers Ko suffisent : l'en-tête EXIF d'un JPEG est au début du fichier. */
const EXIF_HEAD_BYTES = 256 * 1024;

function readFileExif(uri: string): ExifSummary {
  try {
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      return readJpegExif(handle.readBytesSync(EXIF_HEAD_BYTES));
    } finally {
      handle.close();
    }
  } catch {
    return {};
  }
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
    // Le sélecteur décrit la photo ; à défaut (position masquée par Android), on relit le fichier.
    const fromFile = readFileExif(asset.uri);
    return {
      uri: asset.uri,
      takenAt: exifDateToIso(exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime) ?? fromFile.takenAt,
      coordinate: exifCoordinate(exif) ?? fromFile.coordinate,
    };
  }
  const result = await DocumentPicker.getDocumentAsync({
    type: IMPORTABLE_TYPES,
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets[0]) return undefined;
  const uri = result.assets[0].uri;
  return { uri, ...readFileExif(uri) };
}

/**
 * Ré-encode en JPEG : retire toutes les métadonnées du fichier gardé (la position n'est conservée
 * qu'à part, dans la fiche de la photo), convertit le HEIC et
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
  return { uri: await normalize(picked.uri), takenAt: picked.takenAt, coordinate: picked.coordinate };
}
