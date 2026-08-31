import Encoding from 'encoding-japanese';

export function decodeShiftJisBytes(bytes: Uint8Array): string {
  const byteArray = Array.from(bytes);
  const unicodeArray = Encoding.convert(byteArray, { to: 'UNICODE', from: 'SJIS' });
  return Encoding.codeToString(unicodeArray);
}
