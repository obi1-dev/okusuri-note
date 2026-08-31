// src/features/qrScan/QrScanScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import Encoding from 'encoding-japanese';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { QrScanScreen } from './QrScanScreen';

const EXAMPLE_1 =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,S330303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '51,医療法人 工業会病院,13,1,1234567\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,4,Ｃ,1,\r\n' +
  '301,1,【分２ 朝夕食後服用】,5,日分,1,1,\r\n';

// html5-qrcode（内部のZXing）がQRのバイトモード区間を1バイト=1コードポイントとして
// 文字列化した状態を再現する。ZXingの文字コード推定（guessEncoding）が発火しなかった
// 場合の挙動で、実装側はこれを逆変換してShift_JISとしてデコードする。
function encodeAsScannerWouldReturn(text: string): string {
  const sjisBytes = Uint8Array.from(
    Encoding.convert(text, { to: 'SJIS', from: 'UNICODE', type: 'array' }),
  );
  return String.fromCharCode(...sjisBytes);
}

let capturedOnSuccess: ((decodedText: string) => void) | null = null;

// TypeScript's control-flow analysis cannot see that the mock below reassigns
// `capturedOnSuccess` from inside a deeply-nested closure (vi.mock factory ->
// returned object -> mockImplementation function -> vi.fn callback), so after
// the `capturedOnSuccess = null` reset followed by `waitFor(() => expect(...))`
// it incorrectly narrows the variable's flow type to `never` at the call site.
// Reading it through this indirection uses the variable's declared type
// instead of the (incorrect) narrowed one.
function getCapturedOnSuccess(): ((decodedText: string) => void) | null {
  return capturedOnSuccess;
}

vi.mock('html5-qrcode', () => ({
  // A regular `function` (not an arrow function) is required here: vitest 4's
  // mock invokes the implementation via `Reflect.construct` when the mocked
  // class is called with `new`, and `Reflect.construct` throws on non-constructor
  // functions (arrow functions can never be constructors). Returning an object
  // explicitly from a regular function still overrides the constructed `this`,
  // so the mocked instance shape is unchanged.
  Html5Qrcode: vi.fn().mockImplementation(function () {
    return {
      start: vi.fn((_camera: unknown, _config: unknown, onSuccess: (t: string) => void) => {
        capturedOnSuccess = onSuccess;
        return Promise.resolve();
      }),
      stop: vi.fn(() => Promise.resolve()),
    };
  }),
}));

function ListProbe() {
  const { prescriptions } = usePrescriptions();
  return (
    <div>
      <div data-testid="count">{prescriptions.length}</div>
      {/* 件数だけでは日本語の文字化けを検出できない（壊れた文字列でもパースは通り
          1件保存されてしまう）ため、復号結果の日本語そのものを検証する */}
      <div data-testid="facility">{prescriptions[0]?.facilityName ?? ''}</div>
      <div data-testid="medication">{prescriptions[0]?.medications[0]?.name ?? ''}</div>
    </div>
  );
}

function UnlockedApp() {
  const auth = useAuth();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    void auth.setup('123456').then(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <PrescriptionsProvider>
      <Routes>
        <Route path="/scan" element={<QrScanScreen />} />
        <Route path="/" element={<ListProbe />} />
      </Routes>
    </PrescriptionsProvider>
  );
}

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
  await db.prescriptions.clear();
});

describe('QrScanScreen', () => {
  it('parses a scanned JAHIS payload and saves it as a prescription', async () => {
    capturedOnSuccess = null;
    render(
      <MemoryRouter initialEntries={['/scan']}>
        <AuthProvider>
          <UnlockedApp />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(capturedOnSuccess).not.toBeNull());
    await getCapturedOnSuccess()?.(encodeAsScannerWouldReturn(EXAMPLE_1));

    expect(await screen.findByTestId('count')).toHaveTextContent('1');
    expect(screen.getByTestId('facility')).toHaveTextContent('医療法人 工業会病院');
    expect(screen.getByTestId('medication')).toHaveTextContent('ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg');
  });

  // ZXing（html5-qrcodeの内部デコーダ）は自前の文字コード推定を持ち、
  // 連続する2バイト文字が3つ以上あれば SHIFT_JIS と判定して
  // TextDecoder('SHIFT_JIS') で復号済みのUnicode文字列を返す。JAHISのペイロードは
  // 施設名・薬剤名・医師名など日本語だらけなので、実機ではこちらが発火しうる。
  // その場合にバイト列復元（charCodeAt(0)）をかけると日本語のコードポイントが
  // 下位1バイトに切り詰められて壊れるため、実装側はスキップしなければならない。
  it('parses a JAHIS payload that ZXing already decoded as Shift_JIS itself', async () => {
    capturedOnSuccess = null;
    render(
      <MemoryRouter initialEntries={['/scan']}>
        <AuthProvider>
          <UnlockedApp />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(capturedOnSuccess).not.toBeNull());
    // 復号済みの本物のUnicode文字列をそのまま渡す（ZXingが返すもの）
    await getCapturedOnSuccess()?.(EXAMPLE_1);

    expect(await screen.findByTestId('count')).toHaveTextContent('1');
    expect(screen.getByTestId('facility')).toHaveTextContent('医療法人 工業会病院');
    expect(screen.getByTestId('medication')).toHaveTextContent('ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg');
  });

  it('shows an error message when the scanned text is not JAHIS data', async () => {
    capturedOnSuccess = null;
    render(
      <MemoryRouter initialEntries={['/scan']}>
        <AuthProvider>
          <UnlockedApp />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(capturedOnSuccess).not.toBeNull());
    await getCapturedOnSuccess()?.(encodeAsScannerWouldReturn('not-jahis-data'));

    expect(await screen.findByRole('alert')).toHaveTextContent('サポート外のQRコードです');
  });
});
