import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { exifDateToIso, importPhoto } from '@/services/photo-import';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  FileMode: { ReadOnly: 'r' },
  File: jest.fn().mockImplementation(() => ({
    open: () => ({ readBytesSync: () => new Uint8Array([1, 2, 3]), close: () => undefined }),
  })),
}));
jest.mock('expo-image-manipulator', () => {
  const rendered = (width: number, height: number) => ({
    width,
    height,
    saveAsync: jest.fn(async () => ({ uri: `file:///cache/import-${width}x${height}.jpg` })),
  });
  const manipulate = jest.fn((source: unknown) => {
    const big = typeof source === 'string' && source.includes('big');
    const context = {
      resize: jest.fn(() => ({ renderAsync: async () => rendered(4096, 3072) })),
      renderAsync: async () => (big ? rendered(8000, 6000) : rendered(3000, 4000)),
    };
    return context;
  });
  return { ImageManipulator: { manipulate }, SaveFormat: { JPEG: 'jpeg' } };
});

const library = ImagePicker.launchImageLibraryAsync as jest.Mock;
const files = DocumentPicker.getDocumentAsync as jest.Mock;

describe('exifDateToIso', () => {
  it('lit la date EXIF en heure locale', () => {
    expect(exifDateToIso('2024:05:12 14:03:22')).toBe(new Date(2024, 4, 12, 14, 3, 22).toISOString());
  });
  it('ignore ce qui n’est pas une date', () => {
    expect(exifDateToIso(undefined)).toBeUndefined();
    expect(exifDateToIso('hier')).toBeUndefined();
  });
});

describe('importPhoto', () => {
  beforeEach(() => {
    library.mockReset();
    files.mockReset();
  });

  it('ne fait rien si l’utilisateur annule', async () => {
    library.mockResolvedValue({ canceled: true, assets: null });
    await expect(importPhoto('library')).resolves.toBeUndefined();
  });

  it('ré-encode la photo choisie et garde sa date et son lieu de prise de vue', async () => {
    library.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///picker/a.heic', exif: { DateTimeOriginal: '2024:05:12 14:03:22', GPSLatitude: 48.85, GPSLatitudeRef: 'N', GPSLongitude: 2.35, GPSLongitudeRef: 'E', Make: 'Apple' } }],
    });
    const photo = await importPhoto('library');
    expect(library).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], allowsMultipleSelection: false }));
    expect(photo).toEqual({
      uri: 'file:///cache/import-3000x4000.jpg',
      takenAt: new Date(2024, 4, 12, 14, 3, 22).toISOString(),
      coordinate: { latitude: 48.85, longitude: 2.35 },
    });
    // Rien d'autre des métadonnées n'est gardé.
    expect(JSON.stringify(photo)).not.toContain('Apple');
  });

  it('réduit une très grande image venue des fichiers', async () => {
    files.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/big.png' }] });
    const photo = await importPhoto('files');
    expect(files).toHaveBeenCalledWith(expect.objectContaining({ multiple: false, copyToCacheDirectory: true }));
    expect(photo).toEqual({ uri: 'file:///cache/import-4096x3072.jpg' });
  });
});
