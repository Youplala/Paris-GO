export type ExifCoordinate = { latitude: number; longitude: number };
export type ExifSummary = { takenAt?: string; coordinate?: ExifCoordinate };

/** « 2024:05:12 14:03:22 » (EXIF, heure locale) → ISO. */
export function exifDateToIso(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Degrés décimaux depuis un nombre, « 48/1,51/1,2850/100 » ou [48, 51, 28.5]. */
function toDegrees(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const parts = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,\s]+/).filter(Boolean)
      : undefined;
  if (!parts?.length) return undefined;
  const numbers = parts.map((part) => {
    if (typeof part === 'number') return part;
    const [num, den] = String(part).split('/').map(Number);
    return den === undefined ? num : den ? num / den : Number.NaN;
  });
  if (numbers.some((n) => !Number.isFinite(n))) return undefined;
  const [deg = 0, min = 0, sec = 0] = numbers;
  return deg + min / 60 + sec / 3600;
}

/** Applique N/S ou E/O ; une valeur déjà signée (Android) garde son signe sans référence. */
function signed(value: number | undefined, ref: unknown, negative: string) {
  if (value === undefined) return undefined;
  if (typeof ref !== 'string' || !ref.trim()) return value;
  return ref.trim().toUpperCase().startsWith(negative) ? -Math.abs(value) : Math.abs(value);
}

/** Position GPS d'un objet EXIF (expo-image-picker iOS ou Android), si elle est plausible. */
export function exifCoordinate(exif: Record<string, unknown> | null | undefined): ExifCoordinate | undefined {
  if (!exif) return undefined;
  const gps = (exif['{GPS}'] as Record<string, unknown> | undefined) ?? {};
  const latitude = signed(toDegrees(exif.GPSLatitude ?? gps.Latitude), exif.GPSLatitudeRef ?? gps.LatitudeRef, 'S');
  const longitude = signed(toDegrees(exif.GPSLongitude ?? gps.Longitude), exif.GPSLongitudeRef ?? gps.LongitudeRef, 'W');
  return plausible(latitude, longitude);
}

function plausible(latitude?: number, longitude?: number): ExifCoordinate | undefined {
  if (latitude === undefined || longitude === undefined) return undefined;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined;
  // 0,0 : valeur par défaut des appareils sans GPS, jamais une vraie prise de vue à Paris.
  if (Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6) return undefined;
  return { latitude, longitude };
}

/**
 * Lit la date de prise et la position dans l'en-tête EXIF d'un JPEG (bloc APP1). Sert aux images
 * venues de Fichiers, que le sélecteur ne décrit pas. Ne lit rien d'autre.
 */
export function readJpegExif(bytes: Uint8Array): ExifSummary {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return {};
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return {};
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (marker === 0xda || length < 2) return {};
    if (marker === 0xe1 && offset + 10 <= bytes.length
      && String.fromCharCode(...bytes.slice(offset + 4, offset + 8)) === 'Exif') {
      return parseTiff(bytes, offset + 10, Math.min(bytes.length, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return {};
}

function parseTiff(bytes: Uint8Array, start: number, end: number): ExifSummary {
  const little = bytes[start] === 0x49;
  const u16 = (at: number) => (at + 2 > end ? 0 : little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]);
  const u32 = (at: number) => (at + 4 > end ? 0 : little
    ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16)) + bytes[at + 3] * 0x1000000
    : bytes[at] * 0x1000000 + ((bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]));
  type Entry = { type: number; count: number; valueAt: number };
  const readIfd = (ifd: number) => {
    const entries = new Map<number, Entry>();
    const at = start + ifd;
    const count = u16(at);
    for (let i = 0; i < count && i < 200; i += 1) {
      const entry = at + 2 + i * 12;
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      const size = ({ 2: 1, 3: 2, 4: 4, 5: 8 } as Record<number, number>)[type] ?? 1;
      entries.set(u16(entry), { type, count: n, valueAt: size * n > 4 ? start + u32(entry + 8) : entry + 8 });
    }
    return entries;
  };
  const ascii = (entry?: Entry) => entry?.type === 2
    ? String.fromCharCode(...bytes.slice(entry.valueAt, Math.min(end, entry.valueAt + entry.count))).replace(/\0+$/, '')
    : undefined;
  const rationals = (entry?: Entry) => entry?.type === 5
    ? Array.from({ length: Math.min(entry.count, 3) }, (_, i) => {
        const den = u32(entry.valueAt + i * 8 + 4);
        return den ? u32(entry.valueAt + i * 8) / den : Number.NaN;
      })
    : undefined;

  if (u16(start + 2) !== 42) return {};
  const ifd0 = readIfd(u32(start + 4));
  const summary: ExifSummary = {};
  const exifPointer = ifd0.get(0x8769);
  if (exifPointer) {
    const exif = readIfd(u32(exifPointer.valueAt));
    const takenAt = exifDateToIso(ascii(exif.get(0x9003)) ?? ascii(exif.get(0x9004)));
    if (takenAt) summary.takenAt = takenAt;
  }
  const fallbackDate = summary.takenAt ? undefined : exifDateToIso(ascii(ifd0.get(0x0132)));
  if (fallbackDate) summary.takenAt = fallbackDate;
  const gpsPointer = ifd0.get(0x8825);
  if (gpsPointer) {
    const gps = readIfd(u32(gpsPointer.valueAt));
    const latitude = signed(toDegrees(rationals(gps.get(2))), ascii(gps.get(1)), 'S');
    const longitude = signed(toDegrees(rationals(gps.get(4))), ascii(gps.get(3)), 'W');
    const coordinate = plausible(latitude, longitude);
    if (coordinate) summary.coordinate = coordinate;
  }
  return summary;
}
