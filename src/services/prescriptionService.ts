import type { OkusuriNoteDB } from '../storage/db';
import {
  deleteEncryptedPrescription,
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from '../storage/prescriptionRepository';
import { decrypt, encrypt } from '../crypto/encryption';
import type { Prescription } from '../domain/types';

export async function saveDecryptedPrescription(
  db: OkusuriNoteDB,
  key: CryptoKey,
  prescription: Prescription,
): Promise<void> {
  const payload = await encrypt(key, JSON.stringify(prescription));
  await saveEncryptedPrescription(db, {
    id: prescription.id,
    iv: payload.iv,
    ciphertext: payload.ciphertext,
    createdAt: prescription.createdAt,
  });
}

export async function loadAllDecryptedPrescriptions(
  db: OkusuriNoteDB,
  key: CryptoKey,
): Promise<Prescription[]> {
  const rows = await getAllEncryptedPrescriptions(db);
  return Promise.all(
    rows.map(async (row) => {
      const json = await decrypt(key, { iv: row.iv, ciphertext: row.ciphertext });
      return JSON.parse(json) as Prescription;
    }),
  );
}

export async function deletePrescription(db: OkusuriNoteDB, id: string): Promise<void> {
  await deleteEncryptedPrescription(db, id);
}
