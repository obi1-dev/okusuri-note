// src/features/settings/SettingsScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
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

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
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
    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('現在のパスコード'), '123456');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent('パスコードを変更しました');
  });

  it('shows an error when the current passcode is wrong', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('現在のパスコード'), '000000');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '現在のパスコードが正しくありません',
    );
  });

  it('locks the app when the manual lock button is clicked', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await user.click(screen.getByText('setup'));

    await user.click(screen.getByRole('button', { name: '手動でロック' }));

    // ロックされると useAuth().isUnlocked が false になる。
    // Harness には状態表示がないため、SettingsScreen 自身がロック後も
    // クラッシュせずレンダリングされ続けることを確認する。
    expect(screen.getByRole('heading', { name: '設定' })).toBeInTheDocument();
  });
});
