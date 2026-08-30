import Dexie, { type Table } from 'dexie';

export interface EncryptedPrescriptionRow {
  id: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
}

export interface AuthConfigRow {
  id: 'default';
  salt: string;
  verificationIv: string;
  verificationCiphertext: string;
}

export class OkusuriNoteDB extends Dexie {
  prescriptions!: Table<EncryptedPrescriptionRow, string>;
  authConfig!: Table<AuthConfigRow, string>;

  constructor(name = 'okusuri-note') {
    super(name);
    this.version(1).stores({
      prescriptions: 'id, createdAt',
      authConfig: 'id',
    });
  }
}

export const db = new OkusuriNoteDB();
