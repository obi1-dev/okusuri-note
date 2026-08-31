// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { ManualEntryForm } from './ManualEntryForm';

function ListMarker() {
  const { prescriptions } = usePrescriptions();
  return <div data-testid="count">{prescriptions.length}</div>;
}

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <Routes>
        <Route path="/prescriptions/new" element={<ManualEntryForm />} />
        <Route path="/" element={<ListMarker />} />
      </Routes>
    </div>
  );
}

describe('ManualEntryForm', () => {
  it('adds a second medication row and saves the prescription on submit', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/prescriptions/new']}>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('調剤日'), '2026-08-30');
    await user.type(screen.getByLabelText('医療機関・薬局名'), 'テスト薬局');
    await user.type(screen.getByLabelText('薬品名1'), 'テスト錠');

    await user.click(screen.getByText('薬品を追加'));
    expect(screen.getByLabelText('薬品名2')).toBeInTheDocument();

    await user.click(screen.getByText('保存'));

    expect(await screen.findByTestId('count')).toHaveTextContent('1');
  });
});
