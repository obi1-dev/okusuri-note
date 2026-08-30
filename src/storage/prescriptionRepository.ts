import type { EncryptedPrescriptionRow, OkusuriNoteDB } from './db';

export async function saveEncryptedPrescription(
  db: OkusuriNoteDB,
  row: EncryptedPrescriptionRow,
): Promise<void> {
  await db.prescriptions.put(row);
}

export async function getAllEncryptedPrescriptions(
  db: OkusuriNoteDB,
): Promise<EncryptedPrescriptionRow[]> {
  return db.prescriptions.orderBy('createdAt').reverse().toArray();
}

export async function deleteEncryptedPrescription(
  db: OkusuriNoteDB,
  id: string,
): Promise<void> {
  await db.prescriptions.delete(id);
}
