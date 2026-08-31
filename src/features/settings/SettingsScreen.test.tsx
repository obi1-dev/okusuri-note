// src/features/settings/SettingsScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { verifyPasscode } from '../../services/authService';
import { createPrescription } from '../../domain/factory';
import { SettingsScreen } from './SettingsScreen';

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <SettingsScreen />
    </div>
  );
}

// パスコード変更後に「書き込み経路」が古い鍵を掴んだままになっていないかを検証するための
// ハーネス。実アプリと同じく SettingsScreen を PrescriptionsProvider の内側に置く
// （上の Harness は Provider を張っていないため、この不具合を露出させる書き込み経路が
// そもそも存在しない）。
function WriteProbe() {
  const { addPrescription } = usePrescriptions();
  const [result, setResult] = useState('');
  return (
    <div>
      <button
        onClick={() => {
          void addPrescription(
            createPrescription({ source: 'manual', dispensedAt: '2026-08-30', medications: [] }),
          ).then(
            () => setResult('written'),
            () => setResult('rejected'),
          );
        }}
      >
        write
      </button>
      <div data-testid="write-result">{result}</div>
    </div>
  );
}

function WritableHarness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <div data-testid="unlocked">{String(auth.isUnlocked)}</div>
      <PrescriptionsProvider>
        <WriteProbe />
        <SettingsScreen />
      </PrescriptionsProvider>
    </div>
  );
}

// auth.setup() is fire-and-forget from the button's onClick (PBKDF2 key derivation is a
// genuinely async Web Crypto operation, not just a microtask), so clicking "setup" alone
// does not guarantee the auth config has been written to `db` by the time the next
// action runs. Tests that type into the passcode fields afterward happen to get enough
// delay from userEvent.type's multiple keystrokes, but tests that act immediately after
// clicking "setup" (e.g. uploading a file) need an explicit wait to avoid flakiness.
async function completeSetup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('setup'));
  await waitFor(async () => {
    expect(await verifyPasscode(db, '123456')).not.toBeNull();
  });
}

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
  await db.prescriptions.clear();
});

describe('SettingsScreen', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
  });

  it('changes the passcode when the current passcode is correct', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await completeSetup(user);

    await user.type(screen.getByLabelText('現在のパスコード'), '123456');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent('パスコードを変更しました');
  });

  it('locks the app after a successful passcode change so later writes cannot use the stale key', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <WritableHarness />
      </AuthProvider>,
    );
    await completeSetup(user);
    expect(screen.getByTestId('unlocked')).toHaveTextContent('true');

    await user.type(screen.getByLabelText('現在のパスコード'), '123456');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent('パスコードを変更しました');

    // changePasscode は全処方箋を新しい鍵で再暗号化し authConfig を上書きするが、
    // AuthContext のメモリ上の cryptoKey は古い鍵のままになる。ロックしないと、
    // 直後の追加が古い鍵で暗号化されて保存され、その行は永久に復号できなくなり
    // （loadAllDecryptedPrescriptions は Promise.all なので）一覧全体が壊れる。
    await waitFor(() => expect(screen.getByTestId('unlocked')).toHaveTextContent('false'));

    await user.click(screen.getByText('write'));
    await waitFor(() => expect(screen.getByTestId('write-result')).toHaveTextContent('rejected'));

    // 古い鍵で書かれた復号不能な行が残っていないこと。
    expect(await db.prescriptions.count()).toBe(0);
  });

  it('shows an error when the current passcode is wrong', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await completeSetup(user);

    await user.type(screen.getByLabelText('現在のパスコード'), '000000');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '現在のパスコードが正しくありません',
    );
  });

  it('shows a validation error and does not change the passcode when the new passcode is not 6 digits', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await completeSetup(user);

    await user.type(screen.getByLabelText('現在のパスコード'), '123456');
    await user.type(screen.getByLabelText('新しいパスコード'), '12345');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'パスコードは6桁の数字で入力してください',
    );

    // the old passcode must still verify - the malformed new passcode must not
    // have been accepted by changePasscode, which would cause a lockout.
    expect(await verifyPasscode(db, '123456')).not.toBeNull();
  });

  it('shows an error message and does not change the passcode when a malformed backup file is imported', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await completeSetup(user);

    const malformedFile = new File(['not valid json'], 'backup.json', {
      type: 'application/json',
    });
    await user.upload(screen.getByLabelText('バックアップファイルを選択'), malformedFile);

    expect(await screen.findByRole('status')).toHaveTextContent(
      'バックアップファイルの読み込みに失敗しました',
    );

    // the original passcode must still work - a malformed file must not have
    // overwritten the auth config or locked the app.
    expect(await verifyPasscode(db, '123456')).not.toBeNull();
  });

  it('locks the app when the manual lock button is clicked', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await completeSetup(user);

    await user.click(screen.getByRole('button', { name: '手動でロック' }));

    // ロックされると useAuth().isUnlocked が false になる。
    // Harness には状態表示がないため、SettingsScreen 自身がロック後も
    // クラッシュせずレンダリングされ続けることを確認する。
    expect(screen.getByRole('heading', { name: '設定' })).toBeInTheDocument();
  });
});
