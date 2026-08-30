import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { db } from '../storage/db';
import {
  deletePrescription,
  loadAllDecryptedPrescriptions,
  saveDecryptedPrescription,
} from '../services/prescriptionService';
import type { Prescription } from '../domain/types';
import { useAuth } from './AuthContext';

interface PrescriptionsContextValue {
  prescriptions: Prescription[];
  refresh: () => Promise<void>;
  addPrescription: (prescription: Prescription) => Promise<void>;
  updatePrescription: (prescription: Prescription) => Promise<void>;
  removePrescription: (id: string) => Promise<void>;
}

const PrescriptionsContext = createContext<PrescriptionsContextValue | undefined>(undefined);

export function PrescriptionsProvider({ children }: { children: ReactNode }) {
  const { cryptoKey } = useAuth();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);

  const refresh = useCallback(async () => {
    if (!cryptoKey) {
      setPrescriptions([]);
      return;
    }
    const all = await loadAllDecryptedPrescriptions(db, cryptoKey);
    all.sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt));
    setPrescriptions(all);
  }, [cryptoKey]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addPrescription = useCallback(
    async (prescription: Prescription) => {
      if (!cryptoKey) throw new Error('ロックされています');
      await saveDecryptedPrescription(db, cryptoKey, prescription);
      await refresh();
    },
    [cryptoKey, refresh],
  );

  const removePrescription = useCallback(
    async (id: string) => {
      await deletePrescription(db, id);
      await refresh();
    },
    [refresh],
  );

  const value = useMemo<PrescriptionsContextValue>(
    () => ({
      prescriptions,
      refresh,
      addPrescription,
      updatePrescription: addPrescription,
      removePrescription,
    }),
    [prescriptions, refresh, addPrescription, removePrescription],
  );

  return (
    <PrescriptionsContext.Provider value={value}>{children}</PrescriptionsContext.Provider>
  );
}

export function usePrescriptions(): PrescriptionsContextValue {
  const context = useContext(PrescriptionsContext);
  if (!context) throw new Error('usePrescriptions must be used within PrescriptionsProvider');
  return context;
}
