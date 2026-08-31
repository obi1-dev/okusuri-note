// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { createPrescription, createMedication } from '../../domain/factory';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { PrescriptionListScreen } from './PrescriptionListScreen';

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
  await db.prescriptions.clear();
});

function Harness() {
  const auth = useAuth();
  const { addPrescription } = usePrescriptions();
  return (
    <div>
      <span data-testid="unlock-status">{auth.isUnlocked ? 'unlocked' : 'locked'}</span>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({
              source: 'manual',
              dispensedAt: '2026-08-30',
              facilityName: 'テスト薬局',
              medications: [createMedication({ name: 'テスト錠' })],
            }),
          )
        }
      >
        add
      </button>
      <PrescriptionListScreen />
    </div>
  );
}

describe('PrescriptionListScreen', () => {
  it('shows an empty-state message before any records exist', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('まだ記録がありません。')).toBeInTheDocument();
  });

  it('lists a prescription with its facility and medication names after adding one', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByText('setup'));
    await waitFor(() => {
      expect(screen.getByTestId('unlock-status')).toHaveTextContent('unlocked');
    });

    await user.click(screen.getByText('add'));

    expect(await screen.findByText(/テスト薬局/)).toBeInTheDocument();
    expect(screen.getByText(/テスト錠/)).toBeInTheDocument();
  });
});
