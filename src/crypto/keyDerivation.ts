const PBKDF2_ITERATIONS = 100_000;

export function generateSalt(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(16));
}

export async function deriveKey(
  passcode: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const passcodeBytes = new TextEncoder().encode(passcode);
  const baseKey = await crypto.subtle.importKey('raw', passcodeBytes, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
