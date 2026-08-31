// src/features/qrScan/QrScanScreen.tsx
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { decodeShiftJisBytes } from '../../jahis/decode';
import { JahisParseError, parseJahisText } from '../../jahis/parser';
import { usePrescriptions } from '../../context/PrescriptionsContext';

const SCANNER_ELEMENT_ID = 'qr-scanner-region';

export function QrScanScreen() {
  const { addPrescription } = usePrescriptions();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID);
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 250 },
        async (decodedText: string) => {
          try {
            // html5-qrcode の内部デコーダは ZXing で、独自の文字コード推定
            // （guessEncoding）を持つ。連続する2バイト文字が3つ以上あれば SHIFT_JIS と
            // 判定し、TextDecoder('SHIFT_JIS') で復号済みのUnicode文字列を返す。
            // JAHISのペイロードは施設名・薬剤名・医師名など日本語だらけなので、実機では
            // この推定が発火する可能性が高い。その復号済み文字列に対して
            // charCodeAt(0) でバイト列復元をかけると、日本語のコードポイントが下位1バイトに
            // 切り詰められて壊れてしまうため、その場合は復元処理を飛ばす必要がある。
            //
            // 推定が発火しなかった場合、ZXingはバイトモード区間を1バイト=1コードポイントで
            // 文字列化して返すので、全ての文字が 0x00〜0xFF に収まる。逆に 0xFF を超える
            // コードポイントが1つでもあれば、それは既に正しく復号された日本語である。
            const alreadyDecoded = [...decodedText].some((c) => (c.codePointAt(0) ?? 0) > 0xff);
            const jahisText = alreadyDecoded
              ? decodedText
              : decodeShiftJisBytes(Uint8Array.from(decodedText, (c) => c.charCodeAt(0)));
            const prescription = parseJahisText(jahisText);
            await scanner.stop();
            await addPrescription(prescription);
            navigate('/');
          } catch (e) {
            // JahisParseError の具体的な原因（ヘッダー欠落／必須レコード欠落など）は
            // 開発者向けの詳細であり、ユーザーには「サポート外のQRコードです」という
            // 一貫した文言で伝える
            setError(
              e instanceof JahisParseError
                ? 'サポート外のQRコードです。お薬手帳アプリ用のQRコードか確認してください。'
                : '読み取りに失敗しました。',
            );
          }
        },
        () => {
          // 読み取り失敗はフレームごとに発生しうるため無視する
        },
      )
      .catch(() => setError('カメラを起動できませんでした。'));

    return () => {
      void scannerRef.current?.stop().catch(() => undefined);
    };
  }, [addPrescription, navigate]);

  return (
    <div className="p-4">
      <h1 className="text-lg font-bold">QRコードをスキャン</h1>
      {error && <p role="alert">{error}</p>}
      <div id={SCANNER_ELEMENT_ID} />
    </div>
  );
}
