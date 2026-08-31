// src/App.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from './context/AuthContext';
import { App } from './App';

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

describe('App', () => {
  it('shows onboarding first, then the list screen with navigation after setup', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('6桁のパスコードを設定してください')).toBeInTheDocument();

    await typePasscode(user, '123456');
    await typePasscode(user, '123456');

    expect(await screen.findByRole('heading', { name: '服薬記録' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '設定' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'スキャン' })).toBeInTheDocument();
  });
});
