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
  //
  // 消去と書き込みはトランザクションで囲む。形式検証をすり抜けた想定外の失敗
  // （Dexie レベルの書き込みエラーなど）が途中で起きても、authConfig を上書きし
  // prescriptions を空にしたままの半端な状態で残らないようにするため。
  // このアプリのデータはブラウザ内にしか存在せず、バックアップが最後の砦なので、
  // 取り込みの失敗が既存データを道連れにしてはならない。
  await db.transaction('rw', db.authConfig, db.prescriptions, async () => {
    await saveAuthConfig(db, backup.authConfig);
    await db.prescriptions.clear();
    for (const row of backup.prescriptions) {
      await saveEncryptedPrescription(db, row);
    }
  });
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

  // 行ごとの形も検証する。トップレベルの形だけを見ていると、手編集や破損で
  // 壊れた行を含むファイルが検証を通過し、authConfig を上書きし prescriptions を
  // 空にした *後* に書き込みループで失敗して、端末のデータを道連れにしてしまう。
  // 壊れた行が1つでもあればファイル全体を拒否し、DBには一切触れない。
  if (!Array.isArray(candidate.prescriptions)) return false;

  return candidate.prescriptions.every((row: unknown) => {
    if (typeof row !== 'object' || row === null) return false;
    const prescription = row as Partial<EncryptedPrescriptionRow>;
    return (
      typeof prescription.id === 'string' &&
      typeof prescription.iv === 'string' &&
      typeof prescription.ciphertext === 'string' &&
      typeof prescription.createdAt === 'string'
    );
  });
}
