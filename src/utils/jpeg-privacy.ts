/**
 * UIImage recrée parfois un APP1 EXIF, même sans les métadonnées originales. Retirer aussi
 * XMP, IPTC et commentaires ; garder JFIF/ICC/Adobe, nécessaires au décodage et aux couleurs.
 * Les octets de pixels à partir de SOS sont conservés sans nouvelle compression.
 */
export function stripJpegPrivateMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('IMPORT_NOT_JPEG');
  const chunks = [bytes.subarray(0, 2)];
  let at = 2;
  while (at < bytes.length) {
    const start = at;
    if (bytes[at++] !== 0xff) throw new Error('IMPORT_INVALID_JPEG');
    while (bytes[at] === 0xff) at++;
    const marker = bytes[at++];
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.subarray(start));
      const result = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
      return result;
    }
    if (at + 2 > bytes.length) throw new Error('IMPORT_INVALID_JPEG');
    const length = bytes[at] * 256 + bytes[at + 1];
    if (length < 2 || at + length > bytes.length) throw new Error('IMPORT_INVALID_JPEG');
    if (![0xe1, 0xed, 0xfe].includes(marker)) chunks.push(bytes.subarray(start, at + length));
    at += length;
  }
  throw new Error('IMPORT_INVALID_JPEG');
}
