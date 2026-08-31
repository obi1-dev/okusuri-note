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
            // html5-qrcode（内部のjsQR）はQRのバイトモード区間を1バイト=1コードポイントとして
            // 文字列化するため、元のShift_JISバイト列に復元してからデコードする
            const rawBytes = Uint8Array.from(decodedText, (c) => c.charCodeAt(0));
            const jahisText = decodeShiftJisBytes(rawBytes);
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
