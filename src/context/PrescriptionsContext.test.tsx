// src/context/PrescriptionsContext.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createPrescription } from '../domain/factory';
import { AuthProvider, useAuth } from './AuthContext';
import { PrescriptionsProvider, usePrescriptions } from './PrescriptionsContext';

function TestConsumer() {
  const auth = useAuth();
  const { prescriptions, addPrescription, removePrescription } = usePrescriptions();

  return (
    <div>
      <span data-testid="unlock-status">{auth.isUnlocked ? 'unlocked' : 'locked'}</span>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({ source: 'manual', dispensedAt: '2026-01-01', medications: [] }),
          )
        }
      >
        add-old
      </button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({ source: 'manual', dispensedAt: '2026-08-30', medications: [] }),
          )
        }
      >
        add-new
      </button>
      <ul>
        {prescriptions.map((p) => (
          <li key={p.id} onClick={() => removePrescription(p.id)}>
            {p.dispensedAt}
          </li>
        ))}
      </ul>
    </div>
  );
}

describe('PrescriptionsContext', () => {
  it('lists added prescriptions sorted by dispensedAt descending, and removes them', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <PrescriptionsProvider>
          <TestConsumer />
        </PrescriptionsProvider>
      </AuthProvider>,
    );

    await user.click(screen.getByText('setup'));
    await waitFor(() => {
      expect(screen.getByTestId('unlock-status')).toHaveTextContent('unlocked');
    });

    await user.click(screen.getByText('add-old'));
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });

    await user.click(screen.getByText('add-new'));

    const items = await waitFor(() => {
      const els = screen.getAllByRole('listitem');
      expect(els).toHaveLength(2);
      return els;
    });
    expect(items.map((el) => el.textContent)).toEqual(['2026-08-30', '2026-01-01']);

    await user.click(items[0]);
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
  });
});
