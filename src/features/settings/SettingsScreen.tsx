import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../storage/db';
import { changePasscode } from '../../services/passcodeChangeService';
import { exportBackup, importBackup } from '../../services/backupService';

export function SettingsScreen() {
  const { lock } = useAuth();
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const handleChangePasscode = async (event: FormEvent) => {
    event.preventDefault();
    const success = await changePasscode(db, currentPasscode, newPasscode);
    setMessage(
      success ? 'パスコードを変更しました。' : '現在のパスコードが正しくありません。',
    );
    if (success) {
      setCurrentPasscode('');
      setNewPasscode('');
    }
  };

  const handleExport = async () => {
    const backup = await exportBackup(db);
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'okusuri-note-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importBackup(db, JSON.parse(text));
    setMessage('バックアップを読み込みました。ロックして再度アンロックしてください。');
    lock();
  };

  return (
    <div className="p-4 flex flex-col gap-4">
      <h1 className="text-lg font-bold">設定</h1>
      {message && <p role="status">{message}</p>}

      <button type="button" onClick={() => lock()}>
        手動でロック
      </button>

      <form onSubmit={handleChangePasscode} className="flex flex-col gap-2">
        <h2>パスコード変更</h2>
        <label>
          現在のパスコード
          <input
            aria-label="現在のパスコード"
            inputMode="numeric"
            value={currentPasscode}
            onChange={(e) => setCurrentPasscode(e.target.value)}
          />
        </label>
        <label>
          新しいパスコード
          <input
            aria-label="新しいパスコード"
            inputMode="numeric"
            value={newPasscode}
            onChange={(e) => setNewPasscode(e.target.value)}
          />
        </label>
        <button type="submit">変更する</button>
      </form>

      <div>
        <h2>バックアップ</h2>
        <button type="button" onClick={handleExport}>
          エクスポート
        </button>
        <input
          type="file"
          accept="application/json"
          aria-label="バックアップファイルを選択"
          onChange={handleImport}
        />
      </div>
    </div>
  );
}
