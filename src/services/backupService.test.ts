import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';
import { createPrescription } from '../domain/factory';
import { exportBackup, importBackup } from './backupService';

describe('backupService', () => {
  it('exports and imports into a fresh database, preserving the passcode and data', async () => {
    const sourceDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const key = await setupPasscode(sourceDb, '123456');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(sourceDb, key, prescription);

    const backup = await exportBackup(sourceDb);

    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    await importBackup(targetDb, backup);

    const restoredKey = await verifyPasscode(targetDb, '123456');
    expect(restoredKey).not.toBeNull();

    const prescriptions = await loadAllDecryptedPrescriptions(targetDb, restoredKey!);
    expect(prescriptions).toEqual([prescription]);
  });

  it('replaces (does not merge with) an existing local database, so the prescription list still loads after import', async () => {
    const sourceDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const sourceKey = await setupPasscode(sourceDb, '123456');
    const importedPrescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(sourceDb, sourceKey, importedPrescription);
    const backup = await exportBackup(sourceDb);

    // targetDb already has its own, different passcode and its own prescription,
    // encrypted under a different salt/key than the one in the backup.
    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const targetKey = await setupPasscode(targetDb, '999999');
    const preExistingPrescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-01-01',
      medications: [],
    });
    await saveDecryptedPrescription(targetDb, targetKey, preExistingPrescription);

    await importBackup(targetDb, backup);

    const restoredKey = await verifyPasscode(targetDb, '123456');
    expect(restoredKey).not.toBeNull();

    // If the pre-existing row (encrypted under the now-destroyed old key) were still
    // present, decrypting it would throw and reject the whole Promise.all batch.
    const prescriptions = await loadAllDecryptedPrescriptions(targetDb, restoredKey!);
    expect(prescriptions).toEqual([importedPrescription]);
  });

  it('rejects a malformed backup file without touching the existing auth config or data', async () => {
    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    await setupPasscode(targetDb, '111111');

    await expect(
      importBackup(targetDb, { not: 'a backup' } as unknown as Awaited<
        ReturnType<typeof exportBackup>
      >),
    ).rejects.toThrow();

    // the original passcode must still work; a malformed file must not have
    // clobbered the auth config before validation.
    expect(await verifyPasscode(targetDb, '111111')).not.toBeNull();
  });

  // トップレベルの形だけを検証していると、行単位で壊れたバックアップ（手編集や
  // 破損によるもの）は検証を通過し、authConfig を上書きし prescriptions を空にした
  // *後* に書き込みループで失敗する。このアプリはデータがブラウザ内にしか無く
  // バックアップが最後の砦なので、取り込み失敗が既存データを道連れにしてはならない。
  it('rejects a backup containing a malformed prescription row without touching the existing database', async () => {
    const sourceDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const sourceKey = await setupPasscode(sourceDb, '123456');
    await saveDecryptedPrescription(
      sourceDb,
      sourceKey,
      createPrescription({ source: 'manual', dispensedAt: '2026-08-30', medications: [] }),
    );
    const backup = await exportBackup(sourceDb);

    // 1行だけ iv が欠落したバックアップ（`iv` は非インデックス項目なので
    // Dexie の put 自体は成功してしまい、復号時に初めて壊れていることが分かる）
    const corrupted = {
      ...backup,
      prescriptions: [
        ...backup.prescriptions,
        { id: 'broken', ciphertext: 'AAAA', createdAt: '2026-08-30T00:00:00.000Z' },
      ],
    } as unknown as Awaited<ReturnType<typeof exportBackup>>;

    // 取り込み先には別のパスコードと別の処方箋が既にある
    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const targetKey = await setupPasscode(targetDb, '999999');
    const preExisting = createPrescription({
      source: 'manual',
      dispensedAt: '2026-01-01',
      medications: [],
    });
    await saveDecryptedPrescription(targetDb, targetKey, preExisting);

    await expect(importBackup(targetDb, corrupted)).rejects.toThrow();

    // 取り込み先は完全に無傷でなければならない
    const stillValidKey = await verifyPasscode(targetDb, '999999');
    expect(stillValidKey).not.toBeNull();
    expect(await verifyPasscode(targetDb, '123456')).toBeNull();
    expect(await loadAllDecryptedPrescriptions(targetDb, stillValidKey!)).toEqual([preExisting]);
  });

  it('rolls back atomically when a write fails partway through the import', async () => {
    const sourceDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const sourceKey = await setupPasscode(sourceDb, '123456');
    for (const dispensedAt of ['2026-08-30', '2026-08-29']) {
      await saveDecryptedPrescription(
        sourceDb,
        sourceKey,
        createPrescription({ source: 'manual', dispensedAt, medications: [] }),
      );
    }
    const backup = await exportBackup(sourceDb);

    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const targetKey = await setupPasscode(targetDb, '999999');
    const preExisting = createPrescription({
      source: 'manual',
      dispensedAt: '2026-01-01',
      medications: [],
    });
    await saveDecryptedPrescription(targetDb, targetKey, preExisting);

    // 形式検証を通過した後に Dexie レベルの書き込みエラーが起きた場合を再現する。
    // 検証だけでは防げない想定外の失敗でも、DBが中途半端な状態で残ってはならない。
    const put = targetDb.prescriptions.put.bind(targetDb.prescriptions);
    let calls = 0;
    const spy = vi.spyOn(targetDb.prescriptions, 'put').mockImplementation((row) => {
      calls += 1;
      // 同期 throw で十分（saveEncryptedPrescription は async なので拒否として伝播し、
      // Dexie のトランザクションが abort される）。Promise.reject を返すと Dexie の
      // PromiseExtended 型と合わない。
      if (calls === 2) throw new Error('simulated Dexie write failure');
      return put(row);
    });

    try {
      await expect(importBackup(targetDb, backup)).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }

    // authConfig の上書きと prescriptions の全消去がロールバックされていること
    const stillValidKey = await verifyPasscode(targetDb, '999999');
    expect(stillValidKey).not.toBeNull();
    expect(await verifyPasscode(targetDb, '123456')).toBeNull();
    expect(await loadAllDecryptedPrescriptions(targetDb, stillValidKey!)).toEqual([preExisting]);
  });
});
