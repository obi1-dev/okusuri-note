# お薬手帳PWA Phase 1 設計仕様書

- 日付: 2026-08-30
- ステータス: 承認済み（ユーザーレビュー待ち）

## 1. 目的・スコープ

マイナンバー連携やサーバー通信を伴わない、完全にクライアントサイドで完結する服薬記録PWA。JAHIS規格の電子版お薬手帳QRコードを読み取り、暗号化してブラウザのローカルストレージにのみ保存する。スマートフォン・PC双方のブラウザで動作するレスポンシブUIを提供する。

### Phase 1 に含む機能
- JAHIS規格QRコードの読み取り・パース
- パスコード（6桁数字）によるロック・AES-GCM暗号化
- 服薬記録の一覧・詳細表示
- 手動での服薬記録の追加・編集（薬品名等は自由記述、マスタ連携なし）
- 暗号化データのエクスポート/インポート（手動バックアップ）

### Phase 1 で見送る機能（Phase 2以降）
- Google Drive等を用いた自動クラウド同期
- 端末間のQRコード引き継ぎ（データ圧縮・分割QR）
- WebAuthn（生体認証）連携
- 服薬タイマー・通知機能
- 医薬品マスタ連携によるサジェスト機能（無料の公開APIが存在せず、商用APIはAPIキー管理のためのプロキシサーバーが必要になり「サーバーを介さない」方針と矛盾するため見送り）
- マイナポータルAPI連携（事業者審査のハードルが高いため長期課題）

## 2. 技術スタック

| 分類 | 技術 |
|---|---|
| フレームワーク | Vite + React (TypeScript) |
| UI | Tailwind CSS + shadcn/ui |
| ローカルストレージ | Dexie.js（IndexedDBラッパー） |
| 暗号化 | Web Crypto API（PBKDF2 + AES-GCM、外部ライブラリ不使用） |
| QRスキャン | html5-qrcode |
| 文字コード変換 | encoding-japanese（Shift_JIS → UTF-8） |
| PWA化 | vite-plugin-pwa |
| デプロイ | Cloudflare Workers Static Assets |
| テスト | Vitest（単体）、Playwright（E2E） |

## 3. 全体アーキテクチャ

完全クライアントサイドSPA。サーバーには一切データを送信しない。

```
src/
  crypto/     # PBKDF2鍵導出、AES-GCM暗号化・復号のラッパー
  storage/    # Dexie.js経由のIndexedDBアクセス（Repository層、暗号化済みデータのみ保存）
  jahis/      # JAHIS CSVフォーマットのパーサー
  features/   # 画面単位の機能（ロック、一覧、詳細、手動入力、QRスキャン、設定）
```

状態管理はReact Context + useReducerで十分な規模。復号鍵はメモリ上のContextにのみ保持し、いかなる形でも永続化しない。

## 4. デプロイ構成

Cloudflare Workers Static Assets を使用（Cloudflare Pagesは新規プロジェクトでは非推奨のため不採用）。

```jsonc
// wrangler.jsonc
{
  "name": "okusuri-note",
  "main": "worker/index.ts",
  "compatibility_date": "2026-08-30",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": true
  }
}
```

軽量なWorker（`worker/index.ts`）で `env.ASSETS.fetch(request)` の結果にCSP等のセキュリティヘッダーを付与して返す。`assets.binding` を明示しないと `env.ASSETS` が未定義になりデプロイが機能しないため必須。また `run_worker_first` は `true` にする — デフォルトの `false` のままだと静的アセットに一致するリクエスト（`/` や `/assets/*.js` など、実際のトラフィックの大半）がWorkerを経由せず直接配信され、セキュリティヘッダーが本番で一切付与されなくなってしまう（最終レビューで発見）。

## 5. データモデル

個人の服薬記録という性質上データ量は数百件程度に収まる想定のため、フィールド単位の暗号化やインデックス設計はせず、**アンロック時に全レコードを一括復号してメモリ上に保持し、以後はメモリ上の配列に対して操作、書き込み時に再暗号化してDexieに保存**する方式とする。

```ts
interface Prescription {
  id: string;                      // UUID
  source: 'qr' | 'manual';
  dispensedAt: string;             // YYYY-MM-DD（JAHISレコード5、または手動入力）
  facilityName?: string;           // 医療機関・薬局名（レコード11/51）
  prescribingDoctorName?: string;  // レコード15/55
  departmentName?: string;         // 診療科名
  medications: Medication[];
  remarks?: string;                // レコード501
  createdAt: string;               // ISO datetime（アプリ内登録日時）
}

interface Medication {
  id: string;
  name: string;                    // 薬品名称（レコード201）
  quantity?: string;               // 用量（例: "4"）
  unit?: string;                   // 単位（例: "錠"）
  usageText?: string;              // 用法名称（レコード301、例: "毎食後服用"）
  daysOrCount?: string;            // 調剤数量+調剤単位（例: "5日分"）
  supplementalNotes?: string[];    // レコード281/311の補足情報
}
```

### Dexie（IndexedDB）テーブル構成

- `prescriptions`: `{ id, iv, ciphertext, createdAt }` — `ciphertext` は `Prescription` オブジェクトをJSON化しAES-GCM暗号化したもの。`createdAt` のみ平文で保持し、一覧のソート・件数把握に使う（服薬内容自体は含まないため許容範囲と判断）。
- `authConfig`: 単一行、`{ salt, verificationIv, verificationCiphertext }` — パスコード検証用。

JAHISのレコード№201（薬品）と301（用法）はRP番号で対応づけられているため、パーサーはRP番号ごとに薬品情報と用法情報を1つの `Medication` にマージする。

## 6. 暗号化・パスコード認証フロー

**パスコード仕様**: 数字6桁固定。入力UIは `inputmode="numeric"` でソフトキーボードを数字パッドに最適化する。

### 初回設定（オンボーディング）
1. ユーザーが6桁の数字パスコードを設定（確認入力あり）
2. `crypto.getRandomValues` でランダムソルト（16バイト）を生成
3. PBKDF2（反復回数10万回程度、SHA-256）でパスコード＋ソルトから AES-GCM 用の `CryptoKey` を導出
4. 固定の検証用文字列を暗号化し、`iv` と `ciphertext` を `authConfig` テーブルに保存（パスコード自体・鍵自体は一切保存しない）

### アンロック時
1. パスコード入力
2. 保存済みソルトを使い同じ手順で `CryptoKey` を再導出
3. 検証用暗号文の復号を試行し、成功すればパスコード正当と判定
4. 導出した `CryptoKey` をReact Contextにメモリ保持し、`prescriptions` テーブルの全レコードを復号してメモリ上のstateに展開

### ロック
- 手動ロックボタン、またはタブの `visibilitychange` イベントでバックグラウンド遷移時に自動ロック（鍵をメモリから破棄）

### パスコード忘れ・変更
- **パスコードを忘れた場合はデータ完全ロスト**（復元手段なし）。UIの目立つ場所に警告文とエクスポート/バックアップへの導線を表示する
- **パスコード変更**は可能：現在の鍵で全件復号→新パスコードで新ソルト・新鍵を生成→全件再暗号化して保存、という一括移行処理を実装する

## 7. JAHIS QRパーサー

**入力**: html5-qrcode がQRから読み取った生バイト列（Shift_JISエンコードのテキスト）→ encoding-japanese でUTF-8文字列にデコード。

**パース手順**:
1. 先頭行が `JAHISTC` + 2桁数字（例: `JAHISTC01`）であることを検証。バージョン番号は記録するが、Phase 1ではバージョン間の互換性を厳密に区別せず、既知のレコード番号（1, 5, 11, 15, 51, 55, 201, 281, 301, 311, 501）だけを解釈し、未知のレコード番号は無視して読み飛ばす（将来バージョンで項目が増えても壊れない防御的設計）
2. 2行目以降を `CRLF` で分割し、各行を先頭カンマまでで「レコード番号」、残りを `,` 区切りの「フィールド配列」として分解
3. レコード番号ごとに仕様書別表どおりの桁・型でフィールドをマッピング
4. `201`（薬品）と `301`（用法）はRP番号で対応づけ、`281`/`311`（補足）は同じRP番号の `Medication.supplementalNotes` に追加
5. `5`（調剤年月日）は西暦8桁（YYYYMMDD）または和暦7桁（元号1文字+YY+MMDD、元号は M/T/S/H/R）のいずれかなので、和暦→西暦変換ロジックを実装する
6. 全レコードをまとめて1件の `Prescription` オブジェクトに変換し、`source: 'qr'` として保存

**エラー処理**: バージョンヘッダーが存在しない、または必須レコード（1系, 5, 11, 51, 201, 301のいずれも読み取れない）場合は「サポート外のQRコードです」とエラー表示し、保存しない。

**テストデータ**: JAHIS電子版お薬手帳データフォーマット仕様書Ver.1.0（2012年9月、一般社団法人保健医療福祉情報システム工業会）付録に掲載された6つの出力データ例を、Vitestの固定テストケースとして使用する。実際のQRサンプルは入手していないため、この仕様書ベースの合成データが唯一のテスト基盤となる。

## 8. UI・画面構成

1. **オンボーディング** — 初回起動時、6桁パスコード設定（確認入力あり）
2. **ロック画面** — 6桁パスコード入力（数字キーパッド）
3. **一覧画面**（ホーム）— 服薬記録を日付降順で一覧表示。QRスキャン起動・手動追加ボタンを配置
4. **QRスキャン画面** — カメラ起動、読み取り成功時にパース結果のプレビュー→保存確認
5. **詳細画面** — 1件の `Prescription` の全項目を表示。編集・削除も可能
6. **手動追加/編集フォーム** — 医療機関名・日付・薬品（複数追加可、各薬品名/用量/用法は自由記述）を入力
7. **設定画面** — パスコード変更、データのエクスポート（暗号化JSON書き出し）/インポート（読み込み+パスコード入力で復号）

**ナビゲーション**: React Router。スマホ幅ではボトムナビ（一覧／スキャン／設定）、PC幅ではサイドナビに切り替えるレスポンシブ対応。

## 9. テスト戦略

- **Vitest**: JAHISパーサー（仕様書の出力例1〜6を固定データ化）、暗号化/復号ロジック（鍵導出・AES-GCM）、和暦↔西暦変換などの純粋ロジックを単体テスト
- **Playwright**: オンボーディング→パスコード設定→ロック→アンロック→手動追加→一覧表示→エクスポート、という主要フローのE2Eテスト。カメラ入力が絡むQRスキャンのE2E自動化は困難なため対象外とし、パーサー部分は単体テストでカバーする

## 10. 未解決・既知の制約

- 医薬品マスタ連携（サジェスト）はPhase 1では実装しない。将来的に静的データ同梱方式（厚労省/MEDIS公開データ）か、プロキシサーバー経由の商用API利用かを再検討する
- 実際のJAHIS QRサンプルデータを未入手のため、パーサーの実データでの動作確認はPhase 1完了後に実施する
- iOS Safariでの IndexedDB 永続化（`navigator.storage.persist()`）挙動、カメラAPIの権限プロンプト挙動は実装時に個別検証が必要
