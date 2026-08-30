// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

function TestConsumer() {
  const auth = useAuth();
  return (
    <div>
      <div data-testid="status">{auth.isUnlocked ? 'unlocked' : 'locked'}</div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button onClick={() => auth.unlock('123456')}>unlock-correct</button>
      <button onClick={() => auth.unlock('000000')}>unlock-wrong</button>
      <button onClick={() => auth.lock()}>lock</button>
    </div>
  );
}

describe('AuthContext', () => {
  it('unlocks after setup, locks, rejects a wrong passcode, and unlocks again', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await user.click(screen.getByText('setup'));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unlocked'));

    await user.click(screen.getByText('lock'));
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await user.click(screen.getByText('unlock-wrong'));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('locked'));

    await user.click(screen.getByText('unlock-correct'));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unlocked'));
  });
});
