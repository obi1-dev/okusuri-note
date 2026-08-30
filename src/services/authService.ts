import type { OkusuriNoteDB } from '../storage/db';
import { loadAuthConfig, saveAuthConfig } from '../storage/authRepository';
import { deriveKey, generateSalt } from '../crypto/keyDerivation';
import { decrypt, encrypt } from '../crypto/encryption';
import { base64ToBytes, bytesToBase64 } from '../crypto/encoding';

const VERIFICATION_PLAINTEXT = 'okusuri-note-unlock-check';

export async function hasPasscodeConfigured(db: OkusuriNoteDB): Promise<boolean> {
  return (await loadAuthConfig(db)) !== undefined;
}

export async function setupPasscode(db: OkusuriNoteDB, passcode: string): Promise<CryptoKey> {
  const salt = generateSalt();
  const key = await deriveKey(passcode, salt);
  const verification = await encrypt(key, VERIFICATION_PLAINTEXT);

  await saveAuthConfig(db, {
    salt: bytesToBase64(salt),
    verificationIv: verification.iv,
    verificationCiphertext: verification.ciphertext,
  });

  return key;
}

export async function verifyPasscode(
  db: OkusuriNoteDB,
  passcode: string,
): Promise<CryptoKey | null> {
  const config = await loadAuthConfig(db);
  if (!config) return null;

  const salt = base64ToBytes(config.salt);
  const key = await deriveKey(passcode, salt);

  try {
    const decrypted = await decrypt(key, {
      iv: config.verificationIv,
      ciphertext: config.verificationCiphertext,
    });
    return decrypted === VERIFICATION_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}
