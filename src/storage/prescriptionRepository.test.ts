import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from './db';
import {
  deleteEncryptedPrescription,
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from './prescriptionRepository';

describe('prescriptionRepository', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('saves and lists rows ordered by createdAt descending', async () => {
    await saveEncryptedPrescription(db, {
      id: '1',
      iv: 'iv1',
      ciphertext: 'c1',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await saveEncryptedPrescription(db, {
      id: '2',
      iv: 'iv2',
      ciphertext: 'c2',
      createdAt: '2026-06-01T00:00:00.000Z',
    });

    const rows = await getAllEncryptedPrescriptions(db);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('deletes a row by id', async () => {
    await saveEncryptedPrescription(db, {
      id: '1',
      iv: 'iv1',
      ciphertext: 'c1',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    await deleteEncryptedPrescription(db, '1');

    expect(await getAllEncryptedPrescriptions(db)).toEqual([]);
  });
});
