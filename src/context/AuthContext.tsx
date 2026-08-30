import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { db } from '../storage/db';
import { hasPasscodeConfigured, setupPasscode, verifyPasscode } from '../services/authService';

interface AuthContextValue {
  isUnlocked: boolean;
  cryptoKey: CryptoKey | null;
  hasPasscodeSet: boolean | null;
  checkPasscodeConfigured: () => Promise<void>;
  setup: (passcode: string) => Promise<void>;
  unlock: (passcode: string) => Promise<boolean>;
  lock: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [hasPasscodeSet, setHasPasscodeSet] = useState<boolean | null>(null);

  const checkPasscodeConfigured = useCallback(async () => {
    setHasPasscodeSet(await hasPasscodeConfigured(db));
  }, []);

  const setup = useCallback(async (passcode: string) => {
    const key = await setupPasscode(db, passcode);
    setCryptoKey(key);
    setHasPasscodeSet(true);
  }, []);

  const unlock = useCallback(async (passcode: string) => {
    const key = await verifyPasscode(db, passcode);
    if (!key) return false;
    setCryptoKey(key);
    return true;
  }, []);

  const lock = useCallback(() => {
    setCryptoKey(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isUnlocked: cryptoKey !== null,
      cryptoKey,
      hasPasscodeSet,
      checkPasscodeConfigured,
      setup,
      unlock,
      lock,
    }),
    [cryptoKey, hasPasscodeSet, checkPasscodeConfigured, setup, unlock, lock],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
