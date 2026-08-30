interface NumericPadProps {
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export function NumericPad({ value, maxLength, onChange }: NumericPadProps) {
  const handleDigit = (digit: string) => {
    if (value.length >= maxLength) return;
    onChange(value + digit);
  };

  const handleBackspace = () => {
    onChange(value.slice(0, -1));
  };

  return (
    <div>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        readOnly
        value={value}
        aria-label="パスコード"
        maxLength={maxLength}
      />
      <div role="group" aria-label="数字キーパッド" className="grid grid-cols-3 gap-2">
        {DIGITS.map((digit) => (
          <button key={digit} type="button" onClick={() => handleDigit(digit)}>
            {digit}
          </button>
        ))}
        <button type="button" onClick={handleBackspace} aria-label="削除">
          ⌫
        </button>
      </div>
    </div>
  );
}
