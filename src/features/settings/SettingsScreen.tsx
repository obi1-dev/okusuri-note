import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../storage/db';
import { changePasscode } from '../../services/passcodeChangeService';
import { exportBackup, importBackup } from '../../services/backupService';

// アプリ内の他のパスコード入力箇所（NumericPad 経由の OnboardingScreen/LockScreen）は
// 常にちょうど6桁の数字しか送出しない。ここで形式チェックをせずに changePasscode を
// 呼んでしまうと、6桁数字以外の新パスコードで変更が成功してしまい、以後
// LockScreen からは二度とアンロックできなくなる（ロックアウト）。
const PASSCODE_PATTERN = /^\d{6}$/;

export function SettingsScreen() {
  const { lock } = useAuth();
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const handleChangePasscode = async (event: FormEvent) => {
    event.preventDefault();

    if (!PASSCODE_PATTERN.test(currentPasscode) || !PASSCODE_PATTERN.test(newPasscode)) {
      setMessage('パスコードは6桁の数字で入力してください。');
      return;
    }

    const success = await changePasscode(db, currentPasscode, newPasscode);
    setMessage(
      success
        ? 'パスコードを変更しました。新しいパスコードで再度アンロックしてください。'
        : '現在のパスコードが正しくありません。',
    );
    if (success) {
      setCurrentPasscode('');
      setNewPasscode('');
      // changePasscode は全処方箋を新しい鍵で再暗号化し authConfig を上書きするが、
      // AuthContext がメモリに保持している cryptoKey は古い鍵のままになる。ロックせずに
      // このまま処方箋を追加すると古い鍵で暗号化されて保存され、その行は新しい鍵では
      // 永久に復号できない。loadAllDecryptedPrescriptions は Promise.all で一括復号する
      // ため、その1行のせいで以後アンロックのたびに一覧全体の読み込みが失敗する。
      // バックアップ取り込み（handleImport）と同じ理由でここでもロックする。
      lock();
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
    try {
      const text = await file.text();
      await importBackup(db, JSON.parse(text));
      setMessage('バックアップを読み込みました。ロックして再度アンロックしてください。');
      lock();
    } catch {
      setMessage(
        'バックアップファイルの読み込みに失敗しました。ファイルの形式を確認してください。',
      );
    } finally {
      event.target.value = '';
    }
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
            pattern="[0-9]*"
            maxLength={6}
            value={currentPasscode}
            onChange={(e) => setCurrentPasscode(e.target.value)}
          />
        </label>
        <label>
          新しいパスコード
          <input
            aria-label="新しいパスコード"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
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
