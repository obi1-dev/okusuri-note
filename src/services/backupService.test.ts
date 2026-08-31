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
});
