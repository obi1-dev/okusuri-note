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
  if (!isValidBackupFile(backup)) {
    throw new Error('バックアップファイルの形式が正しくありません。');
  }

  // バックアップは端末のデータ全体を置き換えるものとして扱う（マージではない）。
  // 既存の処方箋を先に消しておかないと、インポート後も古い鍵で暗号化された
  // 行が残り続け、一覧取得（Promise.all での一括復号）がその行だけで
  // 失敗し、他の処方箋も含めて全滅してしまう。
  await saveAuthConfig(db, backup.authConfig);
  await db.prescriptions.clear();
  for (const row of backup.prescriptions) {
    await saveEncryptedPrescription(db, row);
  }
}

function isValidBackupFile(value: unknown): value is BackupFile {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<BackupFile>;

  if (candidate.version !== 1) return false;

  const authConfig = candidate.authConfig;
  if (
    typeof authConfig !== 'object' ||
    authConfig === null ||
    typeof authConfig.salt !== 'string' ||
    typeof authConfig.verificationIv !== 'string' ||
    typeof authConfig.verificationCiphertext !== 'string'
  ) {
    return false;
  }

  return Array.isArray(candidate.prescriptions);
}
