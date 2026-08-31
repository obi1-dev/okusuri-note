import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';
import { createPrescription } from '../domain/factory';
import { changePasscode } from './passcodeChangeService';

describe('changePasscode', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('re-encrypts existing data under the new passcode and invalidates the old one', async () => {
    const oldKey = await setupPasscode(db, '111111');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(db, oldKey, prescription);

    const success = await changePasscode(db, '111111', '222222');
    expect(success).toBe(true);

    expect(await verifyPasscode(db, '111111')).toBeNull();
    const newKey = await verifyPasscode(db, '222222');
    expect(newKey).not.toBeNull();

    const prescriptions = await loadAllDecryptedPrescriptions(db, newKey!);
    expect(prescriptions).toEqual([prescription]);
  });

  it('returns false and makes no changes when the current passcode is wrong', async () => {
    await setupPasscode(db, '111111');

    const success = await changePasscode(db, '000000', '222222');
    expect(success).toBe(false);
    expect(await verifyPasscode(db, '111111')).not.toBeNull();
  });
});
