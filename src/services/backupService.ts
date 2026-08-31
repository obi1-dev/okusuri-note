import type { OkusuriNoteDB, EncryptedPrescriptionRow } from '../storage/db';
import { loadAuthConfig, saveAuthConfig } from '../storage/authRepository';
import {
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from '../storage/prescriptionRepository';

export interface BackupFile {
  version: 1;
  authConfig: { salt: string; verificationIv: string; verificationCiphertext: string };
  prescriptions: EncryptedPrescriptionRow[];
}

export async function exportBackup(db: OkusuriNoteDB): Promise<BackupFile> {
  const authConfig = await loadAuthConfig(db);
  if (!authConfig) throw new Error('パスコードが未設定です');

  const prescriptions = await getAllEncryptedPrescriptions(db);

  return {
    version: 1,
    authConfig: {
      salt: authConfig.salt,
      verificationIv: authConfig.verificationIv,
      verificationCiphertext: authConfig.verificationCiphertext,
    },
    prescriptions,
  };
}

export async function importBackup(db: OkusuriNoteDB, backup: BackupFile): Promise<void> {
  await saveAuthConfig(db, backup.authConfig);
  for (const row of backup.prescriptions) {
    await saveEncryptedPrescription(db, row);
  }
}
