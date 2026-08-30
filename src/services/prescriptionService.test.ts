import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { deriveKey, generateSalt } from '../crypto/keyDerivation';
import { createMedication, createPrescription } from '../domain/factory';
import {
  deletePrescription,
  loadAllDecryptedPrescriptions,
  saveDecryptedPrescription,
} from './prescriptionService';

describe('prescriptionService', () => {
  let db: OkusuriNoteDB;
  let key: CryptoKey;

  beforeEach(async () => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    key = await deriveKey('123456', generateSalt());
  });

  it('round-trips a prescription through encrypt-save-load-decrypt', async () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      facilityName: 'テスト薬局',
      medications: [createMedication({ name: 'テスト錠', quantity: '1', unit: '錠' })],
    });

    await saveDecryptedPrescription(db, key, prescription);
    const loaded = await loadAllDecryptedPrescriptions(db, key);

    expect(loaded).toEqual([prescription]);
  });

  it('removes a prescription by id', async () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(db, key, prescription);

    await deletePrescription(db, prescription.id);

    expect(await loadAllDecryptedPrescriptions(db, key)).toEqual([]);
  });
});
