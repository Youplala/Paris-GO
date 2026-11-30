export type ExifCoordinate = { latitude: number; longitude: number };
export type ExifSummary = { takenAt?: string; coordinate?: ExifCoordinate };

/** « 2024:05:12 14:03:22 » (EXIF, heure locale) → ISO. */
export function exifDateToIso(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  return date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d
    || date.getHours() !== h || date.getMinutes() !== mi || date.getSeconds() !== s
    ? undefined : date.toISOString();
}

/** Degrés décimaux depuis un nombre, « 48/1,51/1,2850/100 » ou [48, 51, 28.5]. */
function toDegrees(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const parts = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,\s]+/).filter(Boolean)
      : undefined;
  if (!parts?.length || ![1, 3].includes(parts.length)) return undefined;
  const numbers = parts.map((part) => {
    if (typeof part === 'number') return part;
    const [num, den] = String(part).split('/').map(Number);
    return den === undefined ? num : den ? num / den : Number.NaN;
  });
  if (numbers.some((n) => !Number.isFinite(n))) return undefined;
  const [deg = 0, min = 0, sec = 0] = numbers;
  if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return undefined;
  return (deg < 0 ? -1 : 1) * (Math.abs(deg) + min / 60 + sec / 3600);
}

/** Applique N/S ou E/O ; une valeur déjà signée (Android) garde son signe sans référence. */
function signed(value: number | undefined, ref: unknown, negative: string) {
  if (value === undefined) return undefined;
  if (typeof ref !== 'string' || !ref.trim()) return value;
  const normalized = ref.trim().toUpperCase();
  if (!(negative === 'S' ? ['N', 'S'] : ['E', 'W']).includes(normalized)) return undefined;
  return normalized === negative ? -Math.abs(value) : Math.abs(value);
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
  if (latitude === undefined || longitude === undefined || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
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
      return readTiffExif(bytes.subarray(offset + 10, Math.min(bytes.length, offset + 2 + length)));
    }
    offset += 2 + length;
  }
  return {};
}

export function readTiffExif(bytes: Uint8Array): ExifSummary {
  try { return parseTiff(bytes, 0, bytes.length); } catch { return {}; }
}

function parseTiff(bytes: Uint8Array, start: number, end: number): ExifSummary {
  const need = (at: number, size: number) => {
    if (at < start || size < 0 || at + size > end) throw new Error('EXIF_TRUNCATED');
  };
  need(start, 8);
  if (!((bytes[start] === 0x49 && bytes[start + 1] === 0x49)
    || (bytes[start] === 0x4d && bytes[start + 1] === 0x4d))) return {};
  const little = bytes[start] === 0x49;
  const u16 = (at: number) => { need(at, 2); return little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]; };
  const u32 = (at: number) => { need(at, 4); return little
    ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16)) + bytes[at + 3] * 0x1000000
    : bytes[at] * 0x1000000 + ((bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]); };
  type Entry = { type: number; count: number; valueAt: number };
  const readIfd = (ifd: number) => {
    const entries = new Map<number, Entry>();
    const at = start + ifd;
    const count = u16(at);
    if (count > 200) throw new Error('EXIF_TOO_MANY_TAGS');
    need(at + 2, count * 12 + 4);
    for (let i = 0; i < count; i += 1) {
      const entry = at + 2 + i * 12;
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      const size = ({ 2: 1, 3: 2, 4: 4, 5: 8 } as Record<number, number>)[type] ?? 1;
      const valueAt = size * n > 4 ? start + u32(entry + 8) : entry + 8;
      need(valueAt, size * n);
      entries.set(u16(entry), { type, count: n, valueAt });
    }
    return entries;
  };
  const ascii = (entry?: Entry) => entry?.type === 2
    ? String.fromCharCode(...bytes.slice(entry.valueAt, Math.min(end, entry.valueAt + entry.count))).replace(/\0+$/, '')
    : undefined;
  const rationals = (entry?: Entry) => entry?.type === 5 && entry.count === 3
    ? Array.from({ length: 3 }, (_, i) => {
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
  if (gpsPointer?.type === 4 && gpsPointer.count === 1) {
    const gps = readIfd(u32(gpsPointer.valueAt));
    const latRef = ascii(gps.get(1));
    const lonRef = ascii(gps.get(3));
    const latitude = latRef ? signed(toDegrees(rationals(gps.get(2))), latRef, 'S') : undefined;
    const longitude = lonRef ? signed(toDegrees(rationals(gps.get(4))), lonRef, 'W') : undefined;
    const coordinate = plausible(latitude, longitude);
    if (coordinate) summary.coordinate = coordinate;
  }
  return summary;
}


/** Lecture locale par plages : les pixels (notamment mdat/IDAT) ne sont jamais chargés ici. */
export type ExifReader = { size: number; read: (offset: number, length: number) => Uint8Array };
const MAX_METADATA = 256 * 1024;
const MAX_BOXES = 1024;
const text = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));
const uint = (bytes: Uint8Array, at: number, size: number) => {
  if (size > 8 || at < 0 || at + size > bytes.length) throw new Error('EXIF_RANGE');
  let value = 0;
  for (let i = 0; i < size; i++) value = value * 256 + bytes[at + i];
  if (!Number.isSafeInteger(value)) throw new Error('EXIF_RANGE');
  return value;
};
type Box = { type: string; start: number; end: number };

/** JPEG APP1, PNG eXIf et HEIF Exif (iloc méthode 0/fichier ou 1/idat, sans références externes). */
export function readImageExif(reader: ExifReader): ExifSummary {
  let budget = MAX_METADATA * 4;
  const read = (at: number, size: number) => {
    if (at < 0 || size < 0 || at + size > reader.size || size > MAX_METADATA || (budget -= size) < 0) {
      throw new Error('EXIF_RANGE');
    }
    const bytes = reader.read(at, size);
    if (bytes.length !== size) throw new Error('EXIF_TRUNCATED');
    return bytes;
  };
  const boxes = (start: number, end: number) => {
    const result: Box[] = [];
    for (let at = start; at < end;) {
      if (result.length >= MAX_BOXES) throw new Error('EXIF_BOX_LIMIT');
      const header = read(at, 8);
      let length = uint(header, 0, 4);
      let headerSize = 8;
      if (length === 1) { length = uint(read(at + 8, 8), 0, 8); headerSize = 16; }
      if (length === 0) length = end - at;
      if (length < headerSize || at + length > end) throw new Error('EXIF_BOX_RANGE');
      result.push({ type: text(header, 4, 4), start: at + headerSize, end: at + length });
      at += length;
    }
    return result;
  };
  try {
    const head = read(0, Math.min(12, reader.size));
    if (head[0] === 0xff && head[1] === 0xd8) {
      // Des profils ICC/APP2 volumineux peuvent précéder APP1 : sauter leurs octets.
      for (let at = 2, count = 0; at + 4 <= reader.size && count < MAX_BOXES; count++) {
        const header = read(at, 4);
        if (header[0] !== 0xff || [0xda, 0xd9].includes(header[1])) break;
        const length = uint(header, 2, 2);
        if (length < 2 || at + 2 + length > reader.size) return {};
        if (header[1] === 0xe1 && length >= 8) {
          const data = read(at + 4, length - 2);
          if (text(data, 0, 6) === 'Exif\0\0') return readTiffExif(data.subarray(6));
        }
        at += length + 2;
      }
      return {};
    }
    if (text(head, 0, 8) === '\x89PNG\r\n\x1a\n') {
      for (let at = 8, count = 0; at + 12 <= reader.size && count < MAX_BOXES; count++) {
        const header = read(at, 8);
        const length = uint(header, 0, 4);
        if (at + 12 + length > reader.size) return {};
        if (text(header, 4, 4) === 'eXIf') return readTiffExif(read(at + 8, length));
        if (text(header, 4, 4) === 'IEND') break;
        at += length + 12;
      }
      return {};
    }
    if (text(head, 4, 4) !== 'ftyp') return {};
    const meta = boxes(0, reader.size).find(box => box.type === 'meta');
    if (!meta) return {};
    const children = boxes(meta.start + 4, meta.end);
    const info = children.find(box => box.type === 'iinf');
    const locations = children.find(box => box.type === 'iloc');
    if (!info || !locations) return {};
    const infoVersion = read(info.start, 1)[0];
    if (infoVersion > 1) return {};
    const itemBoxes = boxes(info.start + (infoVersion === 0 ? 6 : 8), info.end).filter(box => box.type === 'infe');
    const items = itemBoxes.flatMap(box => {
        const bytes = read(box.start, Math.min(box.end - box.start, 16));
        const version = bytes[0];
        const idSize = version === 2 ? 2 : version === 3 ? 4 : 0;
        return idSize
          ? [{ id: uint(bytes, 4, idSize), type: text(bytes, 6 + idSize, 4), protected: uint(bytes, 4 + idSize, 2) !== 0 }] : [];
      });
    if (items.length !== itemBoxes.length || new Set(items.map(item => item.id)).size !== items.length) return {};
    const exifIds = items.filter(item => item.type === 'Exif' && !item.protected).map(item => item.id);
    const imageTypes = ['hvc1', 'hev1', 'av01', 'jpeg', 'grid', 'iovl', 'iden', 'unci', 'j2k1', 'vvc1'];
    const images = items.filter(item => imageTypes.includes(item.type));
    const primaryBoxes = children.filter(box => box.type === 'pitm');
    const referenceBoxes = children.filter(box => box.type === 'iref');
    if (primaryBoxes.length > 1 || referenceBoxes.length > 1) return {};
    let primaryId: number | undefined;
    const [primaryBox] = primaryBoxes;
    if (primaryBox) {
      const primary = read(primaryBox.start, primaryBox.end - primaryBox.start);
      if (primary[0] > 1) return {};
      primaryId = uint(primary, 4, primary[0] === 0 ? 2 : 4);
      if (!images.some(item => item.id === primaryId && !item.protected)) return {};
    }
    let exifId: number | undefined;
    const [references] = referenceBoxes;
    const refVersion = references ? read(references.start, 1)[0] : undefined;
    if (refVersion !== undefined && refVersion > 1) return {};
    const descriptions = references ? boxes(references.start + 4, references.end).filter(box => box.type === 'cdsc') : [];
    if (descriptions.length) {
      // L'unicité d'un EXIF ne dit rien de son propriétaire : même dans ce cas, cdsc doit
      // décrire exclusivement le pitm, sans deuxième cible ou autre profil concurrent.
      if (primaryId === undefined) return {};
      const refSize = refVersion === 0 ? 2 : 4;
      const owners = new Map<number, Set<number>>();
      for (const box of descriptions) {
        const bytes = read(box.start, box.end - box.start);
        const from = uint(bytes, 0, refSize);
        const count = uint(bytes, refSize, 2);
        if (count === 0 || count > MAX_BOXES || bytes.length !== refSize + 2 + count * refSize) return {};
        const targets = owners.get(from) ?? new Set<number>();
        for (let i = 0; i < count; i++) {
          targets.add(uint(bytes, refSize + 2 + i * refSize, refSize));
        }
        owners.set(from, targets);
      }
      const primary = primaryId;
      const candidates = exifIds.filter(id => owners.get(id)?.has(primary));
      if (candidates.length !== 1 || owners.get(candidates[0])?.size !== 1) return {};
      exifId = candidates[0];
    } else {
      // Repli limité aux producteurs simples sans relation : exactement un item image et
      // un EXIF. Plusieurs images, des items inconnus ou un primaire contradictoire exigent
      // un placement manuel ; aucune attribution par simple unicité des métadonnées.
      if (exifIds.length !== 1 || images.length !== 1 || images[0].protected || items.length !== 2) return {};
      if (primaryId !== undefined && primaryId !== images[0].id) return {};
      exifId = exifIds[0];
    }
    if (exifId === undefined) return {};
    const loc = read(locations.start, locations.end - locations.start);
    const version = loc[0];
    if (version > 2) return {};
    const offsetSize = loc[4] >> 4, lengthSize = loc[4] & 15;
    const baseSize = loc[5] >> 4, indexSize = version > 0 ? loc[5] & 15 : 0;
    const countSize = version < 2 ? 2 : 4;
    const count = uint(loc, 6, countSize);
    if (count > MAX_BOXES) return {};
    let at = 6 + countSize;
    for (let i = 0; i < count; i++) {
      const id = uint(loc, at, countSize); at += countSize;
      const method = version > 0 ? uint(loc, at, 2) & 15 : 0; if (version > 0) at += 2;
      const reference = uint(loc, at, 2); at += 2;
      const base = uint(loc, at, baseSize); at += baseSize;
      const extents = uint(loc, at, 2); at += 2;
      if (extents > MAX_BOXES) return {};
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (let j = 0; j < extents; j++) {
        uint(loc, at, indexSize); at += indexSize;
        const offset = uint(loc, at, offsetSize); at += offsetSize;
        const length = uint(loc, at, lengthSize); at += lengthSize;
        if (id !== exifId) continue;
        if (reference !== 0 || method > 1 || (total += length) > MAX_METADATA) return {};
        const dataBox = method === 1 ? children.find(box => box.type === 'idat') : undefined;
        if (method === 1 && (!dataBox || base + offset + length > dataBox.end - dataBox.start)) return {};
        chunks.push(read((dataBox?.start ?? 0) + base + offset, length));
      }
      if (id !== exifId) continue;
      const bytes = new Uint8Array(total);
      let position = 0;
      for (const chunk of chunks) { bytes.set(chunk, position); position += chunk.length; }
      // HEIF : offset TIFF relatif à la fin du champ d'offset (4 octets).
      const tiffAt = 4 + uint(bytes, 0, 4);
      return readTiffExif(bytes.subarray(tiffAt));
    }
  } catch { /* Métadonnées absentes, masquées, non prises en charge ou abîmées : aucun GPS inventé. */ }
  return {};
}
