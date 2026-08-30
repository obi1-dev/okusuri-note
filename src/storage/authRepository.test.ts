import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from './db';
import { loadAuthConfig, saveAuthConfig } from './authRepository';

describe('authRepository', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('returns undefined when no auth config has been saved', async () => {
    expect(await loadAuthConfig(db)).toBeUndefined();
  });

  it('saves and loads the auth config', async () => {
    await saveAuthConfig(db, {
      salt: 'c2FsdA==',
      verificationIv: 'aXY=',
      verificationCiphertext: 'Y2lwaGVy',
    });

    expect(await loadAuthConfig(db)).toEqual({
      id: 'default',
      salt: 'c2FsdA==',
      verificationIv: 'aXY=',
      verificationCiphertext: 'Y2lwaGVy',
    });
  });

  it('overwrites the previous auth config on a second save', async () => {
    await saveAuthConfig(db, { salt: 'a', verificationIv: 'b', verificationCiphertext: 'c' });
    await saveAuthConfig(db, { salt: 'x', verificationIv: 'y', verificationCiphertext: 'z' });

    expect(await loadAuthConfig(db)).toEqual({
      id: 'default',
      salt: 'x',
      verificationIv: 'y',
      verificationCiphertext: 'z',
    });
  });
});
