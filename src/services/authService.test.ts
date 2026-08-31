import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { hasPasscodeConfigured, setupPasscode, verifyPasscode } from './authService';

describe('authService', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('reports no passcode configured before setup', async () => {
    expect(await hasPasscodeConfigured(db)).toBe(false);
  });

  it('reports a passcode configured after setup, and verifies it correctly', async () => {
    await setupPasscode(db, '123456');

    expect(await hasPasscodeConfigured(db)).toBe(true);
    expect(await verifyPasscode(db, '123456')).not.toBeNull();
    expect(await verifyPasscode(db, '000000')).toBeNull();
  });

  it('returns a usable key from verifyPasscode', async () => {
    await setupPasscode(db, '123456');
    const key = await verifyPasscode(db, '123456');

    expect(key).not.toBeNull();
    expect(key?.algorithm.name).toBe('AES-GCM');
  });
});
