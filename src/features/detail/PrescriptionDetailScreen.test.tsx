// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createMedication, createPrescription } from '../../domain/factory';
import { db } from '../../storage/db';
import { setupPasscode } from '../../services/authService';
import { saveDecryptedPrescription } from '../../services/prescriptionService';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider } from '../../context/PrescriptionsContext';
import { PrescriptionDetailScreen } from './PrescriptionDetailScreen';

function UnlockOnMount({ passcode, children }: { passcode: string; children: React.ReactNode }) {
  const auth = useAuth();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    void auth.unlock(passcode).then(() => setReady(true));
  }, []);
  return ready ? <>{children}</> : null;
}

describe('PrescriptionDetailScreen', () => {
  it('shows the prescription fields and navigates back to the list after deletion', async () => {
    const key = await setupPasscode(db, '123456');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      facilityName: 'テスト薬局',
      medications: [createMedication({ name: 'テスト錠', quantity: '1', unit: '錠' })],
    });
    await saveDecryptedPrescription(db, key, prescription);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[`/prescriptions/${prescription.id}`]}>
        <AuthProvider>
          <UnlockOnMount passcode="123456">
            <PrescriptionsProvider>
              <Routes>
                <Route path="/prescriptions/:id" element={<PrescriptionDetailScreen />} />
                <Route path="/" element={<div>list-screen-marker</div>} />
              </Routes>
            </PrescriptionsProvider>
          </UnlockOnMount>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('テスト薬局', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('テスト錠', { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '削除' }));

    expect(await screen.findByText('list-screen-marker')).toBeInTheDocument();
  });
});
