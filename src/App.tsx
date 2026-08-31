import { useEffect } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { PrescriptionsProvider } from './context/PrescriptionsContext';
import { OnboardingScreen } from './features/onboarding/OnboardingScreen';
import { LockScreen } from './features/lock/LockScreen';
import { PrescriptionListScreen } from './features/list/PrescriptionListScreen';
import { PrescriptionDetailScreen } from './features/detail/PrescriptionDetailScreen';
import { ManualEntryForm } from './features/manualEntry/ManualEntryForm';
import { QrScanScreen } from './features/qrScan/QrScanScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';

export function App() {
  const { isUnlocked, hasPasscodeSet, checkPasscodeConfigured } = useAuth();

  useEffect(() => {
    void checkPasscodeConfigured();
  }, [checkPasscodeConfigured]);

  if (hasPasscodeSet === null) {
    return <div className="p-4">読み込み中...</div>;
  }

  if (!hasPasscodeSet) {
    return <OnboardingScreen />;
  }

  if (!isUnlocked) {
    return <LockScreen />;
  }

  return (
    <PrescriptionsProvider>
      <div className="flex flex-col min-h-screen">
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<PrescriptionListScreen />} />
            <Route path="/prescriptions/new" element={<ManualEntryForm />} />
            <Route path="/prescriptions/:id" element={<PrescriptionDetailScreen />} />
            <Route path="/scan" element={<QrScanScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <nav className="flex justify-around border-t p-2">
          <Link to="/">一覧</Link>
          <Link to="/scan">スキャン</Link>
          <Link to="/settings">設定</Link>
        </nav>
      </div>
    </PrescriptionsProvider>
  );
}
