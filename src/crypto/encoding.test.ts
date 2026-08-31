import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from './encoding';

describe('base64 round trip', () => {
  it('converts bytes to base64 and back without loss', () => {
    const original = crypto.getRandomValues(new Uint8Array(16));

    const encoded = bytesToBase64(original);
    const decoded = base64ToBytes(encoded);

    expect(Array.from(decoded)).toEqual(Array.from(original));
  });
});
