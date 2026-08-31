import { useState } from 'react';
import { NumericPad } from '../../components/NumericPad';
import { useAuth } from '../../context/AuthContext';

const PASSCODE_LENGTH = 6;

export function OnboardingScreen() {
  const { setup } = useAuth();
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPasscode, setFirstPasscode] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (next: string) => {
    setValue(next);
    if (next.length < PASSCODE_LENGTH) return;

    if (step === 'enter') {
      setError(null);
      setFirstPasscode(next);
      setValue('');
      setStep('confirm');
      return;
    }

    if (next !== firstPasscode) {
      setError('パスコードが一致しません。もう一度入力してください。');
      setValue('');
      setStep('enter');
      setFirstPasscode('');
      return;
    }

    await setup(next);
  };

  return (
    <div className="flex flex-col items-center gap-4 p-6">
      <h1 className="text-lg font-bold">
        {step === 'enter' ? '6桁のパスコードを設定してください' : 'もう一度入力してください'}
      </h1>
      {error && <p role="alert">{error}</p>}
      <NumericPad value={value} maxLength={PASSCODE_LENGTH} onChange={handleChange} />
    </div>
  );
}
