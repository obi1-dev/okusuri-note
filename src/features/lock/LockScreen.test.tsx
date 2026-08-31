// src/features/lock/LockScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { LockScreen } from './LockScreen';

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>seed</button>
      <button onClick={() => auth.lock()}>lock</button>
      <div data-testid="status">{auth.isUnlocked ? 'unlocked' : 'locked'}</div>
      <LockScreen />
    </div>
  );
}

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

describe('LockScreen', () => {
  it('unlocks with the correct passcode and shows an error for a wrong one', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    await user.click(screen.getByText('seed'));
    await user.click(screen.getByText('lock'));
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await typePasscode(user, '000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('正しくありません');
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await typePasscode(user, '123456');
    expect(await screen.findByTestId('status')).toHaveTextContent('unlocked');
  });
});
