import type { AuthConfigRow, OkusuriNoteDB } from './db';

export async function saveAuthConfig(
  db: OkusuriNoteDB,
  config: Omit<AuthConfigRow, 'id'>,
): Promise<void> {
  await db.authConfig.put({ id: 'default', ...config });
}

export async function loadAuthConfig(db: OkusuriNoteDB): Promise<AuthConfigRow | undefined> {
  return db.authConfig.get('default');
}
