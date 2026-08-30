import { describe, expect, it } from 'vitest';
import { deriveKey, generateSalt } from './keyDerivation';
import { decrypt, encrypt } from './encryption';

describe('encryption', () => {
  it('round-trips a plaintext string through encrypt and decrypt', async () => {
    const salt = generateSalt();
    const key = await deriveKey('123456', salt);

    const payload = await encrypt(key, 'hello world');
    const decrypted = await decrypt(key, payload);

    expect(decrypted).toBe('hello world');
  });

  it('derives a functionally identical key for the same passcode and salt', async () => {
    const salt = generateSalt();
    const keyA = await deriveKey('123456', salt);
    const keyB = await deriveKey('123456', salt);

    const payload = await encrypt(keyA, 'same key check');
    const decrypted = await decrypt(keyB, payload);

    expect(decrypted).toBe('same key check');
  });

  it('fails to decrypt with a key derived from a different passcode', async () => {
    const salt = generateSalt();
    const correctKey = await deriveKey('123456', salt);
    const wrongKey = await deriveKey('654321', salt);

    const payload = await encrypt(correctKey, 'secret');

    await expect(decrypt(wrongKey, payload)).rejects.toThrow();
  });
});
