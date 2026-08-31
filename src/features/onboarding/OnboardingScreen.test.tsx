// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { OnboardingScreen } from './OnboardingScreen';

function StatusProbe() {
  const { isUnlocked } = useAuth();
  return <div data-testid="status">{isUnlocked ? 'unlocked' : 'locked'}</div>;
}

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後に authConfig をクリアしてテスト順序への依存をなくす。
// DOM cleanup は src/test-setup.ts で自動的に行われるため、ここではデータベースのみクリアする。
afterEach(async () => {
  await db.authConfig.clear();
});

describe('OnboardingScreen', () => {
  it('unlocks the app after entering the same 6-digit passcode twice', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <OnboardingScreen />
        <StatusProbe />
      </AuthProvider>,
    );

    await typePasscode(user, '123456');
    await typePasscode(user, '123456');

    // setup() は PBKDF2 + AES-GCM の非同期処理を伴うため、DOM に既に存在する
    // status 要素のテキストが更新されるまで waitFor でリトライする。
    // findByTestId は要素の「存在」だけを待つので、この用途には使えない。
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unlocked'));
  });

  it('shows an error and restarts when the confirmation does not match', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <OnboardingScreen />
        <StatusProbe />
      </AuthProvider>,
    );

    await typePasscode(user, '123456');
    await typePasscode(user, '000000');

    expect(await screen.findByRole('alert')).toHaveTextContent('パスコードが一致しません');
    expect(screen.getByTestId('status')).toHaveTextContent('locked');
  });
});
