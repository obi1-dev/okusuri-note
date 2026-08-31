import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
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
});
