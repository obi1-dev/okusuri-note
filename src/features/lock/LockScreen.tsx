import { useState } from 'react';
import { NumericPad } from '../../components/NumericPad';
import { useAuth } from '../../context/AuthContext';

const PASSCODE_LENGTH = 6;

export function LockScreen() {
  const { unlock } = useAuth();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (next: string) => {
    setValue(next);
    setError(null);
    if (next.length < PASSCODE_LENGTH) return;

    const success = await unlock(next);
    if (!success) {
      setError('パスコードが正しくありません。');
    }
    setValue('');
  };

  return (
    <div className="flex flex-col items-center gap-4 p-6">
      <h1 className="text-lg font-bold">パスコードを入力してください</h1>
      {error && <p role="alert">{error}</p>}
      <NumericPad value={value} maxLength={PASSCODE_LENGTH} onChange={handleChange} />
    </div>
  );
}
