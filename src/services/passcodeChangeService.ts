import type { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';

export async function changePasscode(
  db: OkusuriNoteDB,
  currentPasscode: string,
  newPasscode: string,
): Promise<boolean> {
  const currentKey = await verifyPasscode(db, currentPasscode);
  if (!currentKey) return false;

  const prescriptions = await loadAllDecryptedPrescriptions(db, currentKey);
  const newKey = await setupPasscode(db, newPasscode);

  for (const prescription of prescriptions) {
    await saveDecryptedPrescription(db, newKey, prescription);
  }

  return true;
}
