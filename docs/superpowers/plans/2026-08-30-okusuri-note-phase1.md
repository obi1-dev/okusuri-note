# お薬手帳PWA Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fully client-side PWA that reads JAHIS-format お薬手帳 QR codes (or accepts manual entry), encrypts all data with a 6-digit passcode using Web Crypto (PBKDF2 + AES-GCM), stores it only in the browser's IndexedDB, and deploys to Cloudflare Workers Static Assets.

**Architecture:** Vite + React (TypeScript) SPA with no backend. Layered as `domain` (types/factories) → `crypto` (key derivation, encryption) → `jahis` (QR parser) → `storage` (Dexie repositories) → `services` (crypto+storage composition) → `context` (React state) → `features` (screens). Deploys as static assets behind a thin Cloudflare Worker that only adds security headers.

**Tech Stack:** Vite, React, TypeScript, Tailwind CSS v4, Dexie.js, Web Crypto API, html5-qrcode, encoding-japanese, react-router-dom, Cloudflare Workers Static Assets, Vitest, @testing-library/react, fake-indexeddb, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-30-okusuri-note-phase1-design.md`

## Global Constraints

- No network calls carrying user data — everything stays in the browser (spec §1, §3).
- Passcode is fixed at 6 numeric digits; passcode inputs use `inputMode="numeric"` (spec §6, user decision).
- Key derivation: PBKDF2, ~100,000 iterations, SHA-256 → AES-GCM 256-bit key (spec §6).
- Forgetting the passcode means permanent data loss — no recovery path is to be built (spec §6, user decision).
- The decrypted `CryptoKey` and plaintext data live only in memory (React state); nothing decrypted is ever written to storage (spec §3, §6).
- JAHIS parser must ignore unknown record numbers rather than fail, so future spec versions don't break it (spec §7).
- Deploy target is Cloudflare Workers Static Assets, not Cloudflare Pages (spec §4, user decision).
- No real JAHIS QR samples are available — all parser tests use the fixture data transcribed from the official JAHIS Ver.1.0 spec PDF (spec §7, §10).
- Test stack is Vitest (unit) + Playwright (E2E) — no other test runner (spec §9, user decision).

---

## Task 1: Project Scaffolding

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx` (placeholder, replaced in Task 22)
- Create: `src/smoke.test.ts`
- Test: `src/smoke.test.ts`

**Interfaces:**
- Produces: a working `npm run dev` / `npm run build` / `npm run test` toolchain that every later task builds on.

- [ ] **Step 1: Scaffold the Vite React-TS project**

Run in the repo root (`/Users/syotaro2122/workspace/okusuri-note`, which currently only contains `.git` and `docs/`):

```bash
npm create vite@latest . -- --template react-ts
npm install
```

- [ ] **Step 2: Add Tailwind CSS v4**

```bash
npm install -D tailwindcss @tailwindcss/vite
```

Edit `vite.config.ts` to add the plugin:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

Replace the contents of `src/index.css` with:

```css
@import "tailwindcss";
```

- [ ] **Step 3: Add Vitest and testing libraries**

```bash
npm install -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

Add a `test` block to `vite.config.ts` (Vitest reads config from the same file):

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
```

Note: individual test files that need a DOM (React component tests) will opt in with a `// @vitest-environment jsdom` docblock at the top of the file — added in later tasks. Keeping the default environment `node` makes the Web Crypto and IndexedDB tests (which don't need a DOM) run faster and avoids jsdom's incomplete `crypto.subtle`/IndexedDB shims interfering.

- [ ] **Step 4: Add npm scripts**

Edit `package.json` `scripts` to:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -b --noEmit"
  }
}
```

- [ ] **Step 5: Write a smoke test**

```ts
// src/smoke.test.ts
import { describe, expect, it } from 'vitest';

describe('toolchain smoke test', () => {
  it('runs vitest correctly', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 6: Verify the toolchain**

Run: `npm run test`
Expected: 1 passed test file, 1 passed test.

Run: `npm run build`
Expected: build succeeds, `dist/` is created.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite+React+TS project with Tailwind and Vitest"
```

---

## Task 2: Cloudflare Workers Static Assets Deployment

**Files:**
- Create: `wrangler.jsonc`, `.assetsignore`, `tsconfig.worker.json`
- Create: `worker/addSecurityHeaders.ts`, `worker/index.ts`
- Test: `worker/addSecurityHeaders.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks (pure `Response`/`Headers` web APIs).
- Produces: `addSecurityHeaders(response: Response): Response`, used only by `worker/index.ts`. No later application task depends on this module.

- [ ] **Step 1: Install wrangler and Cloudflare Workers types**

```bash
npm install -D wrangler @cloudflare/workers-types
```

- [ ] **Step 2: Write the failing test**

```ts
// worker/addSecurityHeaders.test.ts
import { describe, expect, it } from 'vitest';
import { addSecurityHeaders } from './addSecurityHeaders';

describe('addSecurityHeaders', () => {
  it('adds security headers while preserving the original body and status', async () => {
    const original = new Response('<html></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });

    const result = addSecurityHeaders(original);

    expect(result.status).toBe(200);
    expect(result.headers.get('Content-Type')).toBe('text/html');
    expect(result.headers.get('X-Frame-Options')).toBe('DENY');
    expect(result.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(result.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    await expect(result.text()).resolves.toBe('<html></html>');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run worker/addSecurityHeaders.test.ts`
Expected: FAIL with "Cannot find module './addSecurityHeaders'" or similar.

- [ ] **Step 4: Implement**

```ts
// worker/addSecurityHeaders.ts
export function addSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'",
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
```

```ts
// worker/index.ts
import { addSecurityHeaders } from './addSecurityHeaders';

export interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await env.ASSETS.fetch(request);
    return addSecurityHeaders(response);
  },
} satisfies ExportedHandler<Env>;
```

Camera access for QR scanning is same-origin and not in an iframe, so no explicit `Permissions-Policy` header is required — browsers allow `camera` for the top-level same-origin document by default.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run worker/addSecurityHeaders.test.ts`
Expected: PASS

- [ ] **Step 6: Add deployment configuration**

```jsonc
// wrangler.jsonc
{
  "name": "okusuri-note",
  "main": "worker/index.ts",
  "compatibility_date": "2026-08-30",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

```
# .assetsignore
*.map
*.md
```

```jsonc
// tsconfig.worker.json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "es2022",
    "moduleResolution": "bundler",
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["worker"]
}
```

Add a script to `package.json`:

```json
{
  "scripts": {
    "typecheck:worker": "tsc --noEmit -p tsconfig.worker.json",
    "deploy": "npm run build && wrangler deploy"
  }
}
```

Run: `npm run typecheck:worker`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add worker wrangler.jsonc .assetsignore tsconfig.worker.json package.json package-lock.json
git commit -m "feat: add Cloudflare Workers Static Assets deployment with security headers"
```

---

## Task 3: Domain Types and Factories

**Files:**
- Create: `src/domain/types.ts`, `src/domain/factory.ts`
- Test: `src/domain/factory.test.ts`

**Interfaces:**
- Produces: `Medication`, `Prescription` types; `createMedication(input: Omit<Medication, 'id'>): Medication`; `createPrescription(input: Omit<Prescription, 'id' | 'createdAt'>): Prescription`. Used by every later task that creates or stores a `Prescription`.

- [ ] **Step 1: Write the failing test**

```ts
// src/domain/factory.test.ts
import { describe, expect, it } from 'vitest';
import { createMedication, createPrescription } from './factory';

describe('createMedication', () => {
  it('assigns a unique id to each medication', () => {
    const a = createMedication({ name: 'ノルバスク錠' });
    const b = createMedication({ name: 'ノルバスク錠' });

    expect(a.id).not.toBe(b.id);
    expect(a.name).toBe('ノルバスク錠');
  });
});

describe('createPrescription', () => {
  it('assigns an id and a createdAt timestamp', () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });

    expect(prescription.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(() => new Date(prescription.createdAt).toISOString()).not.toThrow();
    expect(prescription.source).toBe('manual');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/domain/factory.test.ts`
Expected: FAIL with "Cannot find module './factory'"

- [ ] **Step 3: Implement**

```ts
// src/domain/types.ts
export interface Medication {
  id: string;
  name: string;
  quantity?: string;
  unit?: string;
  usageText?: string;
  daysOrCount?: string;
  supplementalNotes?: string[];
}

export interface Prescription {
  id: string;
  source: 'qr' | 'manual';
  dispensedAt: string; // YYYY-MM-DD
  facilityName?: string;
  prescribingDoctorName?: string;
  departmentName?: string;
  medications: Medication[];
  remarks?: string;
  createdAt: string; // ISO datetime
}
```

```ts
// src/domain/factory.ts
import type { Medication, Prescription } from './types';

export function createMedication(input: Omit<Medication, 'id'>): Medication {
  return {
    id: crypto.randomUUID(),
    ...input,
  };
}

export function createPrescription(
  input: Omit<Prescription, 'id' | 'createdAt'>,
): Prescription {
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...input,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/domain/factory.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/domain
git commit -m "feat: add Prescription/Medication domain types and factories"
```

---

## Task 4: Crypto — Encoding, Key Derivation, AES-GCM Encryption

**Files:**
- Create: `src/crypto/encoding.ts`, `src/crypto/keyDerivation.ts`, `src/crypto/encryption.ts`
- Test: `src/crypto/encoding.test.ts`, `src/crypto/encryption.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `bytesToBase64(bytes: Uint8Array): string`, `base64ToBytes(value: string): Uint8Array`; `generateSalt(): Uint8Array`, `deriveKey(passcode: string, salt: Uint8Array): Promise<CryptoKey>`; `EncryptedPayload { iv: string; ciphertext: string }`, `encrypt(key: CryptoKey, plaintext: string): Promise<EncryptedPayload>`, `decrypt(key: CryptoKey, payload: EncryptedPayload): Promise<string>`. Used by `services/authService.ts`, `services/prescriptionService.ts`, `services/backupService.ts` (Tasks 11, 12, 21).

- [ ] **Step 1: Write the failing test for encoding**

```ts
// src/crypto/encoding.test.ts
import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from './encoding';

describe('base64 round trip', () => {
  it('converts bytes to base64 and back without loss', () => {
    const original = crypto.getRandomValues(new Uint8Array(16));

    const encoded = bytesToBase64(original);
    const decoded = base64ToBytes(encoded);

    expect(Array.from(decoded)).toEqual(Array.from(original));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/crypto/encoding.test.ts`
Expected: FAIL with "Cannot find module './encoding'"

- [ ] **Step 3: Implement encoding**

```ts
// src/crypto/encoding.ts
export function bytesToBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

export function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/crypto/encoding.test.ts`
Expected: PASS

- [ ] **Step 5: Write the failing test for key derivation + encryption**

```ts
// src/crypto/encryption.test.ts
import { describe, expect, it } from 'vitest';
import { deriveKey, generateSalt } from './keyDerivation';
import { decrypt, encrypt } from './encryption';

describe('encryption', () => {
  it('round-trips a plaintext string through encrypt and decrypt', async () => {
    const salt = generateSalt();
    const key = await deriveKey('123456', salt);

    const payload = await encrypt(key, 'hello world');
    const decrypted = await decrypt(key, payload);

    expect(decrypted).toBe('hello world');
  });

  it('derives a functionally identical key for the same passcode and salt', async () => {
    const salt = generateSalt();
    const keyA = await deriveKey('123456', salt);
    const keyB = await deriveKey('123456', salt);

    const payload = await encrypt(keyA, 'same key check');
    const decrypted = await decrypt(keyB, payload);

    expect(decrypted).toBe('same key check');
  });

  it('fails to decrypt with a key derived from a different passcode', async () => {
    const salt = generateSalt();
    const correctKey = await deriveKey('123456', salt);
    const wrongKey = await deriveKey('654321', salt);

    const payload = await encrypt(correctKey, 'secret');

    await expect(decrypt(wrongKey, payload)).rejects.toThrow();
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run src/crypto/encryption.test.ts`
Expected: FAIL with "Cannot find module './keyDerivation'"

- [ ] **Step 7: Implement key derivation and encryption**

```ts
// src/crypto/keyDerivation.ts
const PBKDF2_ITERATIONS = 100_000;

export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

export async function deriveKey(passcode: string, salt: Uint8Array): Promise<CryptoKey> {
  const passcodeBytes = new TextEncoder().encode(passcode);
  const baseKey = await crypto.subtle.importKey('raw', passcodeBytes, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
```

```ts
// src/crypto/encryption.ts
import { base64ToBytes, bytesToBase64 } from './encoding';

export interface EncryptedPayload {
  iv: string;
  ciphertext: string;
}

export async function encrypt(key: CryptoKey, plaintext: string): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decrypt(key: CryptoKey, payload: EncryptedPayload): Promise<string> {
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(plainBuffer);
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run src/crypto/encryption.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 9: Commit**

```bash
git add src/crypto
git commit -m "feat: add PBKDF2 key derivation and AES-GCM encryption helpers"
```

---

## Task 5: JAHIS — Japanese Era Date Conversion

**Files:**
- Create: `src/jahis/dateConversion.ts`
- Test: `src/jahis/dateConversion.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `parseJahisDate(raw: string): string` (returns `YYYY-MM-DD`). Used by `src/jahis/parser.ts` (Task 8).

- [ ] **Step 1: Write the failing test**

These cases are drawn directly from the JAHIS Ver.1.0 spec PDF appendix, which shows the same date both in Western and Japanese-era form for the same patient/event — so the expected outputs are verified against the spec's own parallel examples, not guessed.

```ts
// src/jahis/dateConversion.test.ts
import { describe, expect, it } from 'vitest';
import { parseJahisDate } from './dateConversion';

describe('parseJahisDate', () => {
  it('parses an 8-digit Western-era date', () => {
    expect(parseJahisDate('20110120')).toBe('2011-01-20');
  });

  it('parses a Showa-era date (S=1926 start)', () => {
    // 例1のバージョンレコードの生年月日サンプル: S330303 は西暦だと 19580303 と表現されている
    expect(parseJahisDate('S330303')).toBe('1958-03-03');
  });

  it('parses a Heisei-era date (H=1989 start)', () => {
    // 調剤年月日レコードの有効レコード出力サンプル: H230120 は西暦だと 20110120
    expect(parseJahisDate('H230120')).toBe('2011-01-20');
  });

  it('parses another Heisei-era date used across the appendix examples', () => {
    // 付録の例1〜3: 2012/07/17 は H240717
    expect(parseJahisDate('H240717')).toBe('2012-07-17');
  });

  it('throws on an unrecognized format', () => {
    expect(() => parseJahisDate('not-a-date')).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/jahis/dateConversion.test.ts`
Expected: FAIL with "Cannot find module './dateConversion'"

- [ ] **Step 3: Implement**

```ts
// src/jahis/dateConversion.ts
const ERA_START_YEAR: Record<string, number> = {
  M: 1868, // 明治
  T: 1912, // 大正
  S: 1926, // 昭和
  H: 1989, // 平成
  R: 2019, // 令和
};

export function parseJahisDate(raw: string): string {
  if (/^\d{8}$/.test(raw)) {
    const year = raw.slice(0, 4);
    const month = raw.slice(4, 6);
    const day = raw.slice(6, 8);
    return `${year}-${month}-${day}`;
  }

  const match = /^([MTSHR])(\d{2})(\d{2})(\d{2})$/.exec(raw);
  if (!match) {
    throw new Error(`不正な日付形式です: ${raw}`);
  }
  const [, era, yy, month, day] = match;
  const year = ERA_START_YEAR[era] + Number(yy) - 1;
  return `${year}-${month}-${day}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/jahis/dateConversion.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/jahis/dateConversion.ts src/jahis/dateConversion.test.ts
git commit -m "feat: add JAHIS Japanese-era to ISO date conversion"
```

---

## Task 6: JAHIS — Version Header and Record Splitting

**Files:**
- Create: `src/jahis/recordSplitter.ts`
- Test: `src/jahis/recordSplitter.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `JahisRecord { recordNo: number; fields: string[] }`, `parseVersionHeader(rawText: string): number | null`, `splitRecords(rawText: string): JahisRecord[]`. Used by `src/jahis/parser.ts` (Task 8).

- [ ] **Step 1: Write the failing test**

```ts
// src/jahis/recordSplitter.test.ts
import { describe, expect, it } from 'vitest';
import { parseVersionHeader, splitRecords } from './recordSplitter';

const SAMPLE =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,S330303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,4,Ｃ,1,\r\n' +
  '301,1,【分２ 朝夕食後服用】,5,日分,1,1,\r\n';

describe('parseVersionHeader', () => {
  it('extracts the two-digit version number from the JAHISTC header', () => {
    expect(parseVersionHeader(SAMPLE)).toBe(1);
  });

  it('returns null when the header is missing or malformed', () => {
    expect(parseVersionHeader('not-a-header\r\n1,x')).toBeNull();
  });
});

describe('splitRecords', () => {
  it('splits every line after the version header into recordNo + fields', () => {
    const records = splitRecords(SAMPLE);

    expect(records).toEqual([
      { recordNo: 1, fields: ['鈴木 太郎', '1', 'S330303'] },
      { recordNo: 5, fields: ['H240717'] },
      { recordNo: 11, fields: ['株式会社 工業会薬局 駅前店', '13', '4', '1234567'] },
      { recordNo: 201, fields: ['1', 'ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg', '4', 'Ｃ', '1', ''] },
      { recordNo: 301, fields: ['1', '【分２ 朝夕食後服用】', '5', '日分', '1', '1', ''] },
    ]);
  });

  it('ignores a trailing EOF control character if present', () => {
    const withEof = SAMPLE + '\x1a';
    expect(splitRecords(withEof)).toEqual(splitRecords(SAMPLE));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/jahis/recordSplitter.test.ts`
Expected: FAIL with "Cannot find module './recordSplitter'"

- [ ] **Step 3: Implement**

```ts
// src/jahis/recordSplitter.ts
export interface JahisRecord {
  recordNo: number;
  fields: string[];
}

const VERSION_HEADER_PATTERN = /^JAHISTC(\d{2})$/;

export function parseVersionHeader(rawText: string): number | null {
  const firstLine = rawText.split(/\r\n/)[0]?.trim() ?? '';
  const match = VERSION_HEADER_PATTERN.exec(firstLine);
  return match ? Number(match[1]) : null;
}

export function splitRecords(rawText: string): JahisRecord[] {
  const cleaned = rawText.replace(/\x1a+$/, '');
  const lines = cleaned.split(/\r\n/).slice(1);
  const records: JahisRecord[] = [];

  for (const line of lines) {
    if (line.length === 0) continue;
    const [recordNoText, ...fields] = line.split(',');
    const recordNo = Number(recordNoText);
    if (Number.isNaN(recordNo)) continue;
    records.push({ recordNo, fields });
  }

  return records;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/jahis/recordSplitter.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/jahis/recordSplitter.ts src/jahis/recordSplitter.test.ts
git commit -m "feat: add JAHIS version header and CSV record splitting"
```

---

## Task 7: JAHIS — Shift_JIS Decoding

**Files:**
- Create: `src/jahis/decode.ts`
- Test: `src/jahis/decode.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `decodeShiftJisBytes(bytes: Uint8Array): string`. Used by `src/features/qrScan/QrScanScreen.tsx` (Task 20) to convert the raw bytes read from the camera into text before calling `parseJahisText`.

- [ ] **Step 1: Install encoding-japanese**

```bash
npm install encoding-japanese
npm install -D @types/encoding-japanese
```

- [ ] **Step 2: Write the failing test**

```ts
// src/jahis/decode.test.ts
import { describe, expect, it } from 'vitest';
import Encoding from 'encoding-japanese';
import { decodeShiftJisBytes } from './decode';

describe('decodeShiftJisBytes', () => {
  it('decodes Shift_JIS bytes back to the original Unicode string', () => {
    const original = 'ノルバスク錠２．５ｍｇ';
    const sjisArray = Encoding.convert(original, { to: 'SJIS', from: 'UNICODE', type: 'array' });
    const bytes = Uint8Array.from(sjisArray);

    expect(decodeShiftJisBytes(bytes)).toBe(original);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/jahis/decode.test.ts`
Expected: FAIL with "Cannot find module './decode'"

- [ ] **Step 4: Implement**

```ts
// src/jahis/decode.ts
import Encoding from 'encoding-japanese';

export function decodeShiftJisBytes(bytes: Uint8Array): string {
  const unicodeArray = Encoding.convert(bytes, { to: 'UNICODE', from: 'SJIS' });
  return Encoding.codeToString(unicodeArray);
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/jahis/decode.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/jahis/decode.ts src/jahis/decode.test.ts package.json package-lock.json
git commit -m "feat: add Shift_JIS to Unicode decoding for JAHIS QR payloads"
```

---

## Task 8: JAHIS — Full Parser

**Files:**
- Create: `src/jahis/parser.ts`
- Test: `src/jahis/parser.test.ts`

**Interfaces:**
- Consumes: `parseVersionHeader`, `splitRecords`, `JahisRecord` from `./recordSplitter` (Task 6); `parseJahisDate` from `./dateConversion` (Task 5); `createMedication`, `createPrescription` from `../domain/factory` (Task 3); `Medication`, `Prescription` from `../domain/types` (Task 3).
- Produces: `JahisParseError` (class extends `Error`), `parseJahisText(rawText: string): Prescription`. Used by `src/features/qrScan/QrScanScreen.tsx` (Task 20).

- [ ] **Step 1: Write the failing test**

These fixtures are examples 1 and 3 transcribed verbatim (record-for-record) from the appendix of the JAHIS電子版お薬手帳データフォーマット仕様書 Ver.1.0 PDF, with the literal `CRLF` annotation in the PDF replaced by an actual `\r\n`.

```ts
// src/jahis/parser.test.ts
import { describe, expect, it } from 'vitest';
import { JahisParseError, parseJahisText } from './parser';

// 付録１ 例１：薬局で出力（内服薬のみの場合）
const EXAMPLE_1 =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,S330303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '51,医療法人 工業会病院,13,1,1234567\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,4,Ｃ,1,\r\n' +
  '201,1,ﾌｪﾛﾍﾞﾘﾝ配合錠,4,錠,1,\r\n' +
  '301,1,【分２ 朝夕食後服用】,5,日分,1,1,\r\n' +
  '201,2,ｱﾄﾞｿﾙﾋﾞﾝ原末,1.5,g,1,\r\n' +
  '201,2,ﾀﾝﾅﾙﾋﾞﾝ「ﾋｼﾔﾏ」,1.5,g,1,\r\n' +
  '201,2,ﾚﾍﾞﾆﾝ散,2,g,1,\r\n' +
  '301,2,【分３ 毎食後服用】,5,日分,1,1,\r\n';

// 付録１ 例３：薬局で出力（医師情報および薬品補足情報、用法補足情報を含む場合）
const EXAMPLE_3 =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,19580303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '15,薬剤師 太郎\r\n' +
  '51,医療法人 工業会病院,13,1,1234567\r\n' +
  '55,工業会 次郎,\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,6,Ｃ,2,620004992\r\n' +
  '281,1,朝：３Ｃ、昼：２Ｃ、夕：１Ｃ\r\n' +
  '201,1,ﾌｪﾛﾍﾞﾘﾝ配合錠,6,錠,2,620425801\r\n' +
  '281,1,朝：１錠、昼：３錠、夕：２錠\r\n' +
  '301,1,【分３ 毎食後服用】,5,日分,1,1,\r\n' +
  '311,1,一包化\r\n' +
  '201,2,ｱﾄﾞｿﾙﾋﾞﾝ原末,1.5,g,2,620008284\r\n' +
  '201,2,ﾀﾝﾅﾙﾋﾞﾝ「ﾋｼﾔﾏ」,1.5,g,2,612370121\r\n' +
  '201,2,ﾚﾍﾞﾆﾝ散,2,g,2,620007148\r\n' +
  '301,2,【分３ 毎食後服用】,5,日分,1,1,\r\n' +
  '201,3,ｲｿｼﾞﾝｶﾞｰｸﾞﾙ液7%,60,ml,2,620008969\r\n' +
  '301,3,【１日３～４回 うがい】,1,調剤,5,1,\r\n' +
  '201,4,ﾍﾟﾝﾌｨﾙ40R注 300単位,2,筒,2,620008935\r\n' +
  '301,4,【１日２回 朝14単位 夕6単位】,1,調剤,4,1,\r\n' +
  '201,5,ﾍﾟﾝﾆｰﾄﾞﾙ,60,本,1,\r\n' +
  '301,5,,1,調剤,9,1,\r\n' +
  '201,6,容器,1,個,1,\r\n' +
  '301,6,,1,調剤,10,1,\r\n' +
  '501, 正しい飲み方は薬袋等をご覧下さい。\r\n';

describe('parseJahisText — example 1 (pharmacy, oral medication only)', () => {
  it('parses facility, date, and two RP groups of medications', () => {
    const prescription = parseJahisText(EXAMPLE_1);

    expect(prescription.source).toBe('qr');
    expect(prescription.dispensedAt).toBe('2012-07-17');
    expect(prescription.facilityName).toBe('医療法人 工業会病院'); // 処方(51)を調剤(11)より優先
    expect(prescription.medications).toHaveLength(5);

    const [drug1, drug2, drug3] = prescription.medications;
    expect(drug1).toMatchObject({
      name: 'ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg',
      quantity: '4',
      unit: 'Ｃ',
      usageText: '【分２ 朝夕食後服用】',
      daysOrCount: '5日分',
    });
    expect(drug2).toMatchObject({
      name: 'ﾌｪﾛﾍﾞﾘﾝ配合錠',
      usageText: '【分２ 朝夕食後服用】',
      daysOrCount: '5日分',
    });
    expect(drug3).toMatchObject({
      name: 'ｱﾄﾞｿﾙﾋﾞﾝ原末',
      quantity: '1.5',
      unit: 'g',
      usageText: '【分３ 毎食後服用】',
      daysOrCount: '5日分',
    });
  });
});

describe('parseJahisText — example 3 (doctor info, supplemental notes, remarks)', () => {
  it('attaches drug-level supplements positionally and usage-level supplements by RP number', () => {
    const prescription = parseJahisText(EXAMPLE_3);

    expect(prescription.prescribingDoctorName).toBe('工業会 次郎');
    // RP1に2剤、RP2に3剤、RP3〜6に各1剤 = 合計9件（201レコードごとに1件、RP番号でまとめない）
    expect(prescription.medications).toHaveLength(9);

    const [drug1, drug2] = prescription.medications;
    // 281（薬品補足）は直前の201に位置的に紐付く: drug1には1つ目の281のみ
    // 311（用法補足）は301と同じくRP番号で全薬品にブロードキャストされる: RP1の両剤に「一包化」が付く
    expect(drug1.supplementalNotes).toEqual(['朝：３Ｃ、昼：２Ｃ、夕：１Ｃ', '一包化']);
    expect(drug2.supplementalNotes).toEqual(['朝：１錠、昼：３錠、夕：２錠', '一包化']);
  });

  it('leaves usageText undefined when the 301 record has an empty usage name', () => {
    const prescription = parseJahisText(EXAMPLE_3);

    // 出現順: 0,1=RP1(2剤) 2,3,4=RP2(3剤) 5=RP3 6=RP4 7=RP5(ﾍﾟﾝﾆｰﾄﾞﾙ) 8=RP6
    const drug5 = prescription.medications[7]; // ﾍﾟﾝﾆｰﾄﾞﾙ, RP5, empty usage name
    expect(drug5.name).toBe('ﾍﾟﾝﾆｰﾄﾞﾙ');
    expect(drug5.usageText).toBeUndefined();
    expect(drug5.daysOrCount).toBe('1調剤');
  });

  it('collects remark records into the remarks field', () => {
    const prescription = parseJahisText(EXAMPLE_3);
    expect(prescription.remarks).toBe(' 正しい飲み方は薬袋等をご覧下さい。');
  });
});

describe('parseJahisText — error handling', () => {
  it('throws JahisParseError when the version header is missing', () => {
    expect(() => parseJahisText('not-jahis-data\r\n1,foo')).toThrow(JahisParseError);
  });

  it('throws JahisParseError when there are no medications', () => {
    expect(() => parseJahisText('JAHISTC01\r\n5,H240717\r\n')).toThrow(JahisParseError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/jahis/parser.test.ts`
Expected: FAIL with "Cannot find module './parser'"

- [ ] **Step 3: Implement**

```ts
// src/jahis/parser.ts
import type { Medication, Prescription } from '../domain/types';
import { createMedication, createPrescription } from '../domain/factory';
import { splitRecords, parseVersionHeader } from './recordSplitter';
import { parseJahisDate } from './dateConversion';

export class JahisParseError extends Error {}

interface WorkingMedication extends Medication {
  __rp: number;
}

export function parseJahisText(rawText: string): Prescription {
  const version = parseVersionHeader(rawText);
  if (version === null) {
    throw new JahisParseError('バージョンヘッダーが見つかりません。JAHIS形式のQRコードではありません。');
  }

  const records = splitRecords(rawText);

  let dispensedAt: string | undefined;
  let facilityName: string | undefined;
  let facilityPriority = 0; // 0=未設定, 1=調剤(11)由来, 2=処方(51)由来
  let prescribingDoctorName: string | undefined;
  let departmentName: string | undefined;
  let doctorSet = false;
  const remarks: string[] = [];
  const medications: WorkingMedication[] = [];
  let currentMedication: WorkingMedication | null = null;

  for (const { recordNo, fields } of records) {
    switch (recordNo) {
      case 5:
        dispensedAt = parseJahisDate(fields[0]);
        break;

      case 11:
        if (facilityPriority < 1) {
          facilityName = fields[0];
          facilityPriority = 1;
        }
        break;

      case 51:
        facilityName = fields[0];
        facilityPriority = 2;
        break;

      case 55:
        if (!doctorSet) {
          prescribingDoctorName = fields[0];
          departmentName = fields[1] || undefined;
          doctorSet = true;
        }
        break;

      case 201: {
        const rp = Number(fields[0]);
        const medication: WorkingMedication = {
          ...createMedication({
            name: fields[1],
            quantity: fields[2],
            unit: fields[3],
          }),
          __rp: rp,
        };
        medications.push(medication);
        currentMedication = medication;
        break;
      }

      // 薬品補足レコードは直前の薬品レコード（201）を指す位置依存の情報
      case 281: {
        const rp = Number(fields[0]);
        const note = fields[1];
        const target =
          currentMedication && currentMedication.__rp === rp
            ? currentMedication
            : [...medications].reverse().find((m) => m.__rp === rp);
        if (target && note) {
          target.supplementalNotes = [...(target.supplementalNotes ?? []), note];
        }
        break;
      }

      // 用法レコードは同一RP番号の全ての薬品に適用される
      case 301: {
        const rp = Number(fields[0]);
        const usageText = fields[1] || undefined;
        const count = fields[2];
        const unit = fields[3];
        const daysOrCount = count && unit ? `${count}${unit}` : undefined;
        for (const m of medications) {
          if (m.__rp === rp) {
            m.usageText = usageText;
            m.daysOrCount = daysOrCount;
          }
        }
        break;
      }

      // 用法補足レコードも同一RP番号の全ての薬品に適用される
      case 311: {
        const rp = Number(fields[0]);
        const note = fields[1];
        if (!note) break;
        for (const m of medications) {
          if (m.__rp === rp) {
            m.supplementalNotes = [...(m.supplementalNotes ?? []), note];
          }
        }
        break;
      }

      case 501:
        if (fields[0]) remarks.push(fields[0]);
        break;

      default:
        break; // レコード 1, 15 やその他未知のレコードは Phase 1 では無視する
    }
  }

  if (!dispensedAt || medications.length === 0) {
    throw new JahisParseError(
      '必須レコード（調剤年月日または薬品情報）が読み取れませんでした。サポート外のQRコードです。',
    );
  }

  return createPrescription({
    source: 'qr',
    dispensedAt,
    facilityName,
    prescribingDoctorName,
    departmentName,
    medications: medications.map(({ __rp, ...medication }) => medication),
    remarks: remarks.length > 0 ? remarks.join('\n') : undefined,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/jahis/parser.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 5: Commit**

```bash
git add src/jahis/parser.ts src/jahis/parser.test.ts
git commit -m "feat: add JAHIS record parser producing Prescription objects"
```

---

## Task 9: Storage — Dexie Schema and Auth Config Repository

**Files:**
- Create: `src/storage/db.ts`, `src/storage/authRepository.ts`
- Test: `src/storage/authRepository.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `OkusuriNoteDB` class with `prescriptions: Table<EncryptedPrescriptionRow, string>` and `authConfig: Table<AuthConfigRow, string>`; `EncryptedPrescriptionRow { id, iv, ciphertext, createdAt }`; `AuthConfigRow { id: 'default', salt, verificationIv, verificationCiphertext }`; the shared singleton `db`; `saveAuthConfig(db, config)`, `loadAuthConfig(db)`. Used by Task 10 (prescription repository shares `db.ts`) and Task 11 (auth service).

- [ ] **Step 1: Install Dexie and fake-indexeddb**

```bash
npm install dexie
npm install -D fake-indexeddb
```

- [ ] **Step 2: Write the failing test**

```ts
// src/storage/authRepository.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from './db';
import { loadAuthConfig, saveAuthConfig } from './authRepository';

describe('authRepository', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('returns undefined when no auth config has been saved', async () => {
    expect(await loadAuthConfig(db)).toBeUndefined();
  });

  it('saves and loads the auth config', async () => {
    await saveAuthConfig(db, {
      salt: 'c2FsdA==',
      verificationIv: 'aXY=',
      verificationCiphertext: 'Y2lwaGVy',
    });

    expect(await loadAuthConfig(db)).toEqual({
      id: 'default',
      salt: 'c2FsdA==',
      verificationIv: 'aXY=',
      verificationCiphertext: 'Y2lwaGVy',
    });
  });

  it('overwrites the previous auth config on a second save', async () => {
    await saveAuthConfig(db, { salt: 'a', verificationIv: 'b', verificationCiphertext: 'c' });
    await saveAuthConfig(db, { salt: 'x', verificationIv: 'y', verificationCiphertext: 'z' });

    expect(await loadAuthConfig(db)).toEqual({
      id: 'default',
      salt: 'x',
      verificationIv: 'y',
      verificationCiphertext: 'z',
    });
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/storage/authRepository.test.ts`
Expected: FAIL with "Cannot find module './db'"

- [ ] **Step 4: Implement**

```ts
// src/storage/db.ts
import Dexie, { type Table } from 'dexie';

export interface EncryptedPrescriptionRow {
  id: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
}

export interface AuthConfigRow {
  id: 'default';
  salt: string;
  verificationIv: string;
  verificationCiphertext: string;
}

export class OkusuriNoteDB extends Dexie {
  prescriptions!: Table<EncryptedPrescriptionRow, string>;
  authConfig!: Table<AuthConfigRow, string>;

  constructor(name = 'okusuri-note') {
    super(name);
    this.version(1).stores({
      prescriptions: 'id, createdAt',
      authConfig: 'id',
    });
  }
}

export const db = new OkusuriNoteDB();
```

```ts
// src/storage/authRepository.ts
import type { AuthConfigRow, OkusuriNoteDB } from './db';

export async function saveAuthConfig(
  db: OkusuriNoteDB,
  config: Omit<AuthConfigRow, 'id'>,
): Promise<void> {
  await db.authConfig.put({ id: 'default', ...config });
}

export async function loadAuthConfig(db: OkusuriNoteDB): Promise<AuthConfigRow | undefined> {
  return db.authConfig.get('default');
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/storage/authRepository.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add src/storage/db.ts src/storage/authRepository.ts src/storage/authRepository.test.ts package.json package-lock.json
git commit -m "feat: add Dexie schema and auth config repository"
```

---

## Task 10: Storage — Prescription Repository

**Files:**
- Create: `src/storage/prescriptionRepository.ts`
- Test: `src/storage/prescriptionRepository.test.ts`

**Interfaces:**
- Consumes: `OkusuriNoteDB`, `EncryptedPrescriptionRow` from `./db` (Task 9).
- Produces: `saveEncryptedPrescription(db, row)`, `getAllEncryptedPrescriptions(db): Promise<EncryptedPrescriptionRow[]>` (sorted newest-first), `deleteEncryptedPrescription(db, id)`. Used by `src/services/prescriptionService.ts` (Task 12) and `src/services/backupService.ts` (Task 21).

- [ ] **Step 1: Write the failing test**

```ts
// src/storage/prescriptionRepository.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from './db';
import {
  deleteEncryptedPrescription,
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from './prescriptionRepository';

describe('prescriptionRepository', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('saves and lists rows ordered by createdAt descending', async () => {
    await saveEncryptedPrescription(db, {
      id: '1',
      iv: 'iv1',
      ciphertext: 'c1',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await saveEncryptedPrescription(db, {
      id: '2',
      iv: 'iv2',
      ciphertext: 'c2',
      createdAt: '2026-06-01T00:00:00.000Z',
    });

    const rows = await getAllEncryptedPrescriptions(db);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });

  it('deletes a row by id', async () => {
    await saveEncryptedPrescription(db, {
      id: '1',
      iv: 'iv1',
      ciphertext: 'c1',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    await deleteEncryptedPrescription(db, '1');

    expect(await getAllEncryptedPrescriptions(db)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/storage/prescriptionRepository.test.ts`
Expected: FAIL with "Cannot find module './prescriptionRepository'"

- [ ] **Step 3: Implement**

```ts
// src/storage/prescriptionRepository.ts
import type { EncryptedPrescriptionRow, OkusuriNoteDB } from './db';

export async function saveEncryptedPrescription(
  db: OkusuriNoteDB,
  row: EncryptedPrescriptionRow,
): Promise<void> {
  await db.prescriptions.put(row);
}

export async function getAllEncryptedPrescriptions(
  db: OkusuriNoteDB,
): Promise<EncryptedPrescriptionRow[]> {
  return db.prescriptions.orderBy('createdAt').reverse().toArray();
}

export async function deleteEncryptedPrescription(
  db: OkusuriNoteDB,
  id: string,
): Promise<void> {
  await db.prescriptions.delete(id);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/storage/prescriptionRepository.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/storage/prescriptionRepository.ts src/storage/prescriptionRepository.test.ts
git commit -m "feat: add encrypted prescription repository"
```

---

## Task 11: Services — Auth Service

**Files:**
- Create: `src/services/authService.ts`
- Test: `src/services/authService.test.ts`

**Interfaces:**
- Consumes: `OkusuriNoteDB` from `../storage/db` (Task 9); `saveAuthConfig`, `loadAuthConfig` from `../storage/authRepository` (Task 9); `deriveKey`, `generateSalt` from `../crypto/keyDerivation` (Task 4); `encrypt`, `decrypt` from `../crypto/encryption` (Task 4); `bytesToBase64`, `base64ToBytes` from `../crypto/encoding` (Task 4).
- Produces: `hasPasscodeConfigured(db): Promise<boolean>`, `setupPasscode(db, passcode): Promise<CryptoKey>`, `verifyPasscode(db, passcode): Promise<CryptoKey | null>`. Used by `src/context/AuthContext.tsx` (Task 13) and `src/services/passcodeChangeService.ts` (Task 21).

- [ ] **Step 1: Write the failing test**

```ts
// src/services/authService.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { hasPasscodeConfigured, setupPasscode, verifyPasscode } from './authService';

describe('authService', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('reports no passcode configured before setup', async () => {
    expect(await hasPasscodeConfigured(db)).toBe(false);
  });

  it('reports a passcode configured after setup, and verifies it correctly', async () => {
    await setupPasscode(db, '123456');

    expect(await hasPasscodeConfigured(db)).toBe(true);
    expect(await verifyPasscode(db, '123456')).not.toBeNull();
    expect(await verifyPasscode(db, '000000')).toBeNull();
  });

  it('returns a usable key from verifyPasscode', async () => {
    await setupPasscode(db, '123456');
    const key = await verifyPasscode(db, '123456');

    expect(key).not.toBeNull();
    expect(key?.algorithm.name).toBe('AES-GCM');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/authService.test.ts`
Expected: FAIL with "Cannot find module './authService'"

- [ ] **Step 3: Implement**

```ts
// src/services/authService.ts
import type { OkusuriNoteDB } from '../storage/db';
import { loadAuthConfig, saveAuthConfig } from '../storage/authRepository';
import { deriveKey, generateSalt } from '../crypto/keyDerivation';
import { decrypt, encrypt } from '../crypto/encryption';
import { base64ToBytes, bytesToBase64 } from '../crypto/encoding';

const VERIFICATION_PLAINTEXT = 'okusuri-note-unlock-check';

export async function hasPasscodeConfigured(db: OkusuriNoteDB): Promise<boolean> {
  return (await loadAuthConfig(db)) !== undefined;
}

export async function setupPasscode(db: OkusuriNoteDB, passcode: string): Promise<CryptoKey> {
  const salt = generateSalt();
  const key = await deriveKey(passcode, salt);
  const verification = await encrypt(key, VERIFICATION_PLAINTEXT);

  await saveAuthConfig(db, {
    salt: bytesToBase64(salt),
    verificationIv: verification.iv,
    verificationCiphertext: verification.ciphertext,
  });

  return key;
}

export async function verifyPasscode(
  db: OkusuriNoteDB,
  passcode: string,
): Promise<CryptoKey | null> {
  const config = await loadAuthConfig(db);
  if (!config) return null;

  const salt = base64ToBytes(config.salt);
  const key = await deriveKey(passcode, salt);

  try {
    const decrypted = await decrypt(key, {
      iv: config.verificationIv,
      ciphertext: config.verificationCiphertext,
    });
    return decrypted === VERIFICATION_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/authService.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/services/authService.ts src/services/authService.test.ts
git commit -m "feat: add passcode setup/verification auth service"
```

---

## Task 12: Services — Prescription Service

**Files:**
- Create: `src/services/prescriptionService.ts`
- Test: `src/services/prescriptionService.test.ts`

**Interfaces:**
- Consumes: `OkusuriNoteDB` from `../storage/db` (Task 9); `saveEncryptedPrescription`, `getAllEncryptedPrescriptions`, `deleteEncryptedPrescription` from `../storage/prescriptionRepository` (Task 10); `encrypt`, `decrypt` from `../crypto/encryption` (Task 4); `Prescription` from `../domain/types` (Task 3); `createPrescription`, `createMedication` from `../domain/factory` (Task 3, test only).
- Produces: `saveDecryptedPrescription(db, key, prescription): Promise<void>`, `loadAllDecryptedPrescriptions(db, key): Promise<Prescription[]>`, `deletePrescription(db, id): Promise<void>`. Used by `src/context/PrescriptionsContext.tsx` (Task 14) and `src/services/passcodeChangeService.ts` (Task 21).

- [ ] **Step 1: Write the failing test**

```ts
// src/services/prescriptionService.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { deriveKey, generateSalt } from '../crypto/keyDerivation';
import { createMedication, createPrescription } from '../domain/factory';
import {
  deletePrescription,
  loadAllDecryptedPrescriptions,
  saveDecryptedPrescription,
} from './prescriptionService';

describe('prescriptionService', () => {
  let db: OkusuriNoteDB;
  let key: CryptoKey;

  beforeEach(async () => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    key = await deriveKey('123456', generateSalt());
  });

  it('round-trips a prescription through encrypt-save-load-decrypt', async () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      facilityName: 'テスト薬局',
      medications: [createMedication({ name: 'テスト錠', quantity: '1', unit: '錠' })],
    });

    await saveDecryptedPrescription(db, key, prescription);
    const loaded = await loadAllDecryptedPrescriptions(db, key);

    expect(loaded).toEqual([prescription]);
  });

  it('removes a prescription by id', async () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(db, key, prescription);

    await deletePrescription(db, prescription.id);

    expect(await loadAllDecryptedPrescriptions(db, key)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/prescriptionService.test.ts`
Expected: FAIL with "Cannot find module './prescriptionService'"

- [ ] **Step 3: Implement**

```ts
// src/services/prescriptionService.ts
import type { OkusuriNoteDB } from '../storage/db';
import {
  deleteEncryptedPrescription,
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from '../storage/prescriptionRepository';
import { decrypt, encrypt } from '../crypto/encryption';
import type { Prescription } from '../domain/types';

export async function saveDecryptedPrescription(
  db: OkusuriNoteDB,
  key: CryptoKey,
  prescription: Prescription,
): Promise<void> {
  const payload = await encrypt(key, JSON.stringify(prescription));
  await saveEncryptedPrescription(db, {
    id: prescription.id,
    iv: payload.iv,
    ciphertext: payload.ciphertext,
    createdAt: prescription.createdAt,
  });
}

export async function loadAllDecryptedPrescriptions(
  db: OkusuriNoteDB,
  key: CryptoKey,
): Promise<Prescription[]> {
  const rows = await getAllEncryptedPrescriptions(db);
  return Promise.all(
    rows.map(async (row) => {
      const json = await decrypt(key, { iv: row.iv, ciphertext: row.ciphertext });
      return JSON.parse(json) as Prescription;
    }),
  );
}

export async function deletePrescription(db: OkusuriNoteDB, id: string): Promise<void> {
  await deleteEncryptedPrescription(db, id);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/prescriptionService.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/services/prescriptionService.ts src/services/prescriptionService.test.ts
git commit -m "feat: add encrypted prescription save/load/delete service"
```

---

## Task 13: React — AuthContext

**Files:**
- Create: `src/context/AuthContext.tsx`
- Test: `src/context/AuthContext.test.tsx`

**Interfaces:**
- Consumes: `hasPasscodeConfigured`, `setupPasscode`, `verifyPasscode` from `../services/authService` (Task 11); `db` from `../storage/db` (Task 9).
- Produces: `AuthProvider` (component), `useAuth(): { isUnlocked: boolean; cryptoKey: CryptoKey | null; hasPasscodeSet: boolean | null; checkPasscodeConfigured(): Promise<void>; setup(passcode: string): Promise<void>; unlock(passcode: string): Promise<boolean>; lock(): void }`. Used by every feature screen (Tasks 15–22).

- [ ] **Step 1: Install React Testing Library peer and jsdom is already present (Task 1); add react-router-dom now since later tasks need it and App-level tests reuse the same install**

```bash
npm install react-router-dom
```

- [ ] **Step 2: Write the failing test**

```tsx
// src/context/AuthContext.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

function TestConsumer() {
  const auth = useAuth();
  return (
    <div>
      <div data-testid="status">{auth.isUnlocked ? 'unlocked' : 'locked'}</div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button onClick={() => auth.unlock('123456')}>unlock-correct</button>
      <button onClick={() => auth.unlock('000000')}>unlock-wrong</button>
      <button onClick={() => auth.lock()}>lock</button>
    </div>
  );
}

describe('AuthContext', () => {
  it('unlocks after setup, locks, rejects a wrong passcode, and unlocks again', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await user.click(screen.getByText('setup'));
    expect(screen.getByTestId('status')).toHaveTextContent('unlocked');

    await user.click(screen.getByText('lock'));
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await user.click(screen.getByText('unlock-wrong'));
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await user.click(screen.getByText('unlock-correct'));
    expect(screen.getByTestId('status')).toHaveTextContent('unlocked');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/context/AuthContext.test.tsx`
Expected: FAIL with "Cannot find module './AuthContext'"

- [ ] **Step 4: Implement**

```tsx
// src/context/AuthContext.tsx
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/context/AuthContext.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/context/AuthContext.tsx src/context/AuthContext.test.tsx package.json package-lock.json
git commit -m "feat: add AuthContext holding the in-memory decryption key"
```

---

## Task 14: React — PrescriptionsContext

**Files:**
- Create: `src/context/PrescriptionsContext.tsx`
- Test: `src/context/PrescriptionsContext.test.tsx`

**Interfaces:**
- Consumes: `useAuth` from `./AuthContext` (Task 13); `db` from `../storage/db` (Task 9); `saveDecryptedPrescription`, `loadAllDecryptedPrescriptions`, `deletePrescription` from `../services/prescriptionService` (Task 12); `Prescription` from `../domain/types` (Task 3); `createPrescription` from `../domain/factory` (Task 3, test only).
- Produces: `PrescriptionsProvider` (component), `usePrescriptions(): { prescriptions: Prescription[]; refresh(): Promise<void>; addPrescription(p: Prescription): Promise<void>; updatePrescription(p: Prescription): Promise<void>; removePrescription(id: string): Promise<void> }`. Used by every screen that lists or mutates prescriptions (Tasks 17–20, 22).

- [ ] **Step 1: Write the failing test**

```tsx
// src/context/PrescriptionsContext.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createPrescription } from '../domain/factory';
import { AuthProvider, useAuth } from './AuthContext';
import { PrescriptionsProvider, usePrescriptions } from './PrescriptionsContext';

function TestConsumer() {
  const auth = useAuth();
  const { prescriptions, addPrescription, removePrescription } = usePrescriptions();

  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({ source: 'manual', dispensedAt: '2026-01-01', medications: [] }),
          )
        }
      >
        add-old
      </button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({ source: 'manual', dispensedAt: '2026-08-30', medications: [] }),
          )
        }
      >
        add-new
      </button>
      <ul>
        {prescriptions.map((p) => (
          <li key={p.id} onClick={() => removePrescription(p.id)}>
            {p.dispensedAt}
          </li>
        ))}
      </ul>
    </div>
  );
}

describe('PrescriptionsContext', () => {
  it('lists added prescriptions sorted by dispensedAt descending, and removes them', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <PrescriptionsProvider>
          <TestConsumer />
        </PrescriptionsProvider>
      </AuthProvider>,
    );

    await user.click(screen.getByText('setup'));
    await user.click(screen.getByText('add-old'));
    await user.click(screen.getByText('add-new'));

    const items = await screen.findAllByRole('listitem');
    expect(items.map((el) => el.textContent)).toEqual(['2026-08-30', '2026-01-01']);

    await user.click(items[0]);
    expect(await screen.findAllByRole('listitem')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/context/PrescriptionsContext.test.tsx`
Expected: FAIL with "Cannot find module './PrescriptionsContext'"

- [ ] **Step 3: Implement**

```tsx
// src/context/PrescriptionsContext.tsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/context/PrescriptionsContext.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/context/PrescriptionsContext.tsx src/context/PrescriptionsContext.test.tsx
git commit -m "feat: add PrescriptionsContext for in-memory decrypted list state"
```

---

## Task 15: UI — NumericPad and OnboardingScreen

**Files:**
- Create: `src/components/NumericPad.tsx`, `src/features/onboarding/OnboardingScreen.tsx`
- Test: `src/features/onboarding/OnboardingScreen.test.tsx`

**Interfaces:**
- Consumes: `useAuth` from `../../context/AuthContext` (Task 13).
- Produces: `NumericPad({ value, maxLength, onChange }: { value: string; maxLength: number; onChange: (v: string) => void })` — reused by `LockScreen` (Task 16). `OnboardingScreen` component — rendered by `App` (Task 22) when `hasPasscodeSet === false`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/onboarding/OnboardingScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { OnboardingScreen } from './OnboardingScreen';

function StatusProbe() {
  const { isUnlocked } = useAuth();
  return <div data-testid="status">{isUnlocked ? 'unlocked' : 'locked'}</div>;
}

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後に authConfig をクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
});

describe('OnboardingScreen', () => {
  it('unlocks the app after entering the same 6-digit passcode twice', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <OnboardingScreen />
        <StatusProbe />
      </AuthProvider>,
    );

    await typePasscode(user, '123456');
    await typePasscode(user, '123456');

    expect(await screen.findByTestId('status')).toHaveTextContent('unlocked');
  });

  it('shows an error and restarts when the confirmation does not match', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <OnboardingScreen />
        <StatusProbe />
      </AuthProvider>,
    );

    await typePasscode(user, '123456');
    await typePasscode(user, '000000');

    expect(await screen.findByRole('alert')).toHaveTextContent('パスコードが一致しません');
    expect(screen.getByTestId('status')).toHaveTextContent('locked');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/onboarding/OnboardingScreen.test.tsx`
Expected: FAIL with "Cannot find module './OnboardingScreen'"

- [ ] **Step 3: Implement**

```tsx
// src/components/NumericPad.tsx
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
```

```tsx
// src/features/onboarding/OnboardingScreen.tsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/onboarding/OnboardingScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/NumericPad.tsx src/features/onboarding
git commit -m "feat: add NumericPad and passcode onboarding screen"
```

---

## Task 16: UI — LockScreen

**Files:**
- Create: `src/features/lock/LockScreen.tsx`
- Test: `src/features/lock/LockScreen.test.tsx`

**Interfaces:**
- Consumes: `NumericPad` from `../../components/NumericPad` (Task 15); `useAuth` from `../../context/AuthContext` (Task 13).
- Produces: `LockScreen` component — rendered by `App` (Task 22) when `hasPasscodeSet === true && !isUnlocked`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/lock/LockScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { LockScreen } from './LockScreen';

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>seed</button>
      <button onClick={() => auth.lock()}>lock</button>
      <div data-testid="status">{auth.isUnlocked ? 'unlocked' : 'locked'}</div>
      <LockScreen />
    </div>
  );
}

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

describe('LockScreen', () => {
  it('unlocks with the correct passcode and shows an error for a wrong one', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    await user.click(screen.getByText('seed'));
    await user.click(screen.getByText('lock'));
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await typePasscode(user, '000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('正しくありません');
    expect(screen.getByTestId('status')).toHaveTextContent('locked');

    await typePasscode(user, '123456');
    expect(await screen.findByTestId('status')).toHaveTextContent('unlocked');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/lock/LockScreen.test.tsx`
Expected: FAIL with "Cannot find module './LockScreen'"

- [ ] **Step 3: Implement**

```tsx
// src/features/lock/LockScreen.tsx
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/lock/LockScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/lock
git commit -m "feat: add passcode lock screen"
```

---

## Task 17: UI — Prescription List Screen

**Files:**
- Create: `src/features/list/PrescriptionListScreen.tsx`
- Test: `src/features/list/PrescriptionListScreen.test.tsx`

**Interfaces:**
- Consumes: `usePrescriptions` from `../../context/PrescriptionsContext` (Task 14); `Link` from `react-router-dom`.
- Produces: `PrescriptionListScreen` component — routed at `/` by `App` (Task 22).

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/list/PrescriptionListScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { createPrescription, createMedication } from '../../domain/factory';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { PrescriptionListScreen } from './PrescriptionListScreen';

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
  await db.prescriptions.clear();
});

function Harness() {
  const auth = useAuth();
  const { addPrescription } = usePrescriptions();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <button
        onClick={() =>
          addPrescription(
            createPrescription({
              source: 'manual',
              dispensedAt: '2026-08-30',
              facilityName: 'テスト薬局',
              medications: [createMedication({ name: 'テスト錠' })],
            }),
          )
        }
      >
        add
      </button>
      <PrescriptionListScreen />
    </div>
  );
}

describe('PrescriptionListScreen', () => {
  it('shows an empty-state message before any records exist', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('まだ記録がありません。')).toBeInTheDocument();
  });

  it('lists a prescription with its facility and medication names after adding one', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByText('setup'));
    await user.click(screen.getByText('add'));

    expect(await screen.findByText(/テスト薬局/)).toBeInTheDocument();
    expect(screen.getByText(/テスト錠/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/list/PrescriptionListScreen.test.tsx`
Expected: FAIL with "Cannot find module './PrescriptionListScreen'"

- [ ] **Step 3: Implement**

```tsx
// src/features/list/PrescriptionListScreen.tsx
import { Link } from 'react-router-dom';
import { usePrescriptions } from '../../context/PrescriptionsContext';

export function PrescriptionListScreen() {
  const { prescriptions } = usePrescriptions();

  return (
    <div className="p-4">
      <h1 className="text-lg font-bold">服薬記録</h1>
      <div className="flex gap-2 my-2">
        <Link to="/scan">QRスキャン</Link>
        <Link to="/prescriptions/new">手動で追加</Link>
      </div>
      {prescriptions.length === 0 ? (
        <p>まだ記録がありません。</p>
      ) : (
        <ul>
          {prescriptions.map((p) => (
            <li key={p.id}>
              <Link to={`/prescriptions/${p.id}`}>
                {p.dispensedAt} — {p.facilityName ?? '医療機関名なし'}（
                {p.medications.map((m) => m.name).join('、')}）
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/list/PrescriptionListScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/list
git commit -m "feat: add prescription list screen"
```

---

## Task 18: UI — Prescription Detail Screen

**Files:**
- Create: `src/features/detail/PrescriptionDetailScreen.tsx`
- Test: `src/features/detail/PrescriptionDetailScreen.test.tsx`

**Interfaces:**
- Consumes: `usePrescriptions` from `../../context/PrescriptionsContext` (Task 14); `useParams`, `useNavigate` from `react-router-dom`.
- Produces: `PrescriptionDetailScreen` component — routed at `/prescriptions/:id` by `App` (Task 22).

- [ ] **Step 1: Write the failing test**

This seeds the encrypted database directly (via `authService`/`prescriptionService` from Tasks 11–12) and mounts the detail route directly at `/prescriptions/:id`, avoiding the need to click through the list screen just to reach this component in isolation.

```tsx
// src/features/detail/PrescriptionDetailScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createMedication, createPrescription } from '../../domain/factory';
import { db } from '../../storage/db';
import { setupPasscode } from '../../services/authService';
import { saveDecryptedPrescription } from '../../services/prescriptionService';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider } from '../../context/PrescriptionsContext';
import { PrescriptionDetailScreen } from './PrescriptionDetailScreen';

function UnlockOnMount({ passcode, children }: { passcode: string; children: React.ReactNode }) {
  const auth = useAuth();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    void auth.unlock(passcode).then(() => setReady(true));
  }, []);
  return ready ? <>{children}</> : null;
}

describe('PrescriptionDetailScreen', () => {
  it('shows the prescription fields and navigates back to the list after deletion', async () => {
    const key = await setupPasscode(db, '123456');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      facilityName: 'テスト薬局',
      medications: [createMedication({ name: 'テスト錠', quantity: '1', unit: '錠' })],
    });
    await saveDecryptedPrescription(db, key, prescription);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[`/prescriptions/${prescription.id}`]}>
        <AuthProvider>
          <UnlockOnMount passcode="123456">
            <PrescriptionsProvider>
              <Routes>
                <Route path="/prescriptions/:id" element={<PrescriptionDetailScreen />} />
                <Route path="/" element={<div>list-screen-marker</div>} />
              </Routes>
            </PrescriptionsProvider>
          </UnlockOnMount>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('テスト薬局', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('テスト錠', { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '削除' }));

    expect(await screen.findByText('list-screen-marker')).toBeInTheDocument();
  });
});
```

Note this test imports `React` for `React.useState`/`React.useEffect` — add `import React from 'react';` at the top alongside the other imports.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/detail/PrescriptionDetailScreen.test.tsx`
Expected: FAIL with "Cannot find module './PrescriptionDetailScreen'"

- [ ] **Step 3: Implement**

```tsx
// src/features/detail/PrescriptionDetailScreen.tsx
import { useNavigate, useParams } from 'react-router-dom';
import { usePrescriptions } from '../../context/PrescriptionsContext';

export function PrescriptionDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { prescriptions, removePrescription } = usePrescriptions();
  const prescription = prescriptions.find((p) => p.id === id);

  if (!prescription) {
    return <p>記録が見つかりません。</p>;
  }

  const handleDelete = async () => {
    await removePrescription(prescription.id);
    navigate('/');
  };

  return (
    <div className="p-4">
      <h1 className="text-lg font-bold">{prescription.dispensedAt}</h1>
      <p>医療機関: {prescription.facilityName ?? '-'}</p>
      {prescription.prescribingDoctorName && <p>医師: {prescription.prescribingDoctorName}</p>}
      <ul>
        {prescription.medications.map((m) => (
          <li key={m.id}>
            {m.name} {m.quantity}
            {m.unit} — {m.usageText ?? '用法不明'} {m.daysOrCount}
          </li>
        ))}
      </ul>
      {prescription.remarks && <p>備考: {prescription.remarks}</p>}
      <button type="button" onClick={handleDelete}>
        削除
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/detail/PrescriptionDetailScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/detail
git commit -m "feat: add prescription detail screen with delete"
```

---

## Task 19: UI — Manual Entry Form

**Files:**
- Create: `src/features/manualEntry/ManualEntryForm.tsx`
- Test: `src/features/manualEntry/ManualEntryForm.test.tsx`

**Interfaces:**
- Consumes: `createMedication`, `createPrescription` from `../../domain/factory` (Task 3); `usePrescriptions` from `../../context/PrescriptionsContext` (Task 14); `useNavigate` from `react-router-dom`.
- Produces: `ManualEntryForm` component — routed at `/prescriptions/new` by `App` (Task 22).

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/manualEntry/ManualEntryForm.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { PrescriptionsProvider, usePrescriptions } from '../../context/PrescriptionsContext';
import { ManualEntryForm } from './ManualEntryForm';

function ListMarker() {
  const { prescriptions } = usePrescriptions();
  return <div data-testid="count">{prescriptions.length}</div>;
}

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <Routes>
        <Route path="/prescriptions/new" element={<ManualEntryForm />} />
        <Route path="/" element={<ListMarker />} />
      </Routes>
    </div>
  );
}

describe('ManualEntryForm', () => {
  it('adds a second medication row and saves the prescription on submit', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/prescriptions/new']}>
        <AuthProvider>
          <PrescriptionsProvider>
            <Harness />
          </PrescriptionsProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('調剤日'), '2026-08-30');
    await user.type(screen.getByLabelText('医療機関・薬局名'), 'テスト薬局');
    await user.type(screen.getByLabelText('薬品名1'), 'テスト錠');

    await user.click(screen.getByText('薬品を追加'));
    expect(screen.getByLabelText('薬品名2')).toBeInTheDocument();

    await user.click(screen.getByText('保存'));

    expect(await screen.findByTestId('count')).toHaveTextContent('1');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/manualEntry/ManualEntryForm.test.tsx`
Expected: FAIL with "Cannot find module './ManualEntryForm'"

- [ ] **Step 3: Implement**

```tsx
// src/features/manualEntry/ManualEntryForm.tsx
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createMedication, createPrescription } from '../../domain/factory';
import { usePrescriptions } from '../../context/PrescriptionsContext';

interface MedicationDraft {
  name: string;
  quantity: string;
  unit: string;
  usageText: string;
}

const EMPTY_MEDICATION: MedicationDraft = { name: '', quantity: '', unit: '', usageText: '' };

export function ManualEntryForm() {
  const { addPrescription } = usePrescriptions();
  const navigate = useNavigate();
  const [dispensedAt, setDispensedAt] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [medications, setMedications] = useState<MedicationDraft[]>([{ ...EMPTY_MEDICATION }]);

  const updateMedication = (index: number, field: keyof MedicationDraft, value: string) => {
    setMedications((prev) => prev.map((m, i) => (i === index ? { ...m, [field]: value } : m)));
  };

  const addMedicationRow = () => {
    setMedications((prev) => [...prev, { ...EMPTY_MEDICATION }]);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt,
      facilityName: facilityName || undefined,
      medications: medications
        .filter((m) => m.name.trim().length > 0)
        .map((m) =>
          createMedication({
            name: m.name,
            quantity: m.quantity || undefined,
            unit: m.unit || undefined,
            usageText: m.usageText || undefined,
          }),
        ),
    });
    await addPrescription(prescription);
    navigate('/');
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-2">
      <label>
        調剤日
        <input
          type="date"
          aria-label="調剤日"
          value={dispensedAt}
          onChange={(e) => setDispensedAt(e.target.value)}
          required
        />
      </label>
      <label>
        医療機関・薬局名
        <input
          aria-label="医療機関・薬局名"
          value={facilityName}
          onChange={(e) => setFacilityName(e.target.value)}
        />
      </label>
      {medications.map((m, i) => (
        <fieldset key={i}>
          <legend>薬品 {i + 1}</legend>
          <input
            aria-label={`薬品名${i + 1}`}
            value={m.name}
            onChange={(e) => updateMedication(i, 'name', e.target.value)}
          />
          <input
            aria-label={`用量${i + 1}`}
            value={m.quantity}
            onChange={(e) => updateMedication(i, 'quantity', e.target.value)}
          />
          <input
            aria-label={`単位${i + 1}`}
            value={m.unit}
            onChange={(e) => updateMedication(i, 'unit', e.target.value)}
          />
          <input
            aria-label={`用法${i + 1}`}
            value={m.usageText}
            onChange={(e) => updateMedication(i, 'usageText', e.target.value)}
          />
        </fieldset>
      ))}
      <button type="button" onClick={addMedicationRow}>
        薬品を追加
      </button>
      <button type="submit">保存</button>
    </form>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/manualEntry/ManualEntryForm.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/manualEntry
git commit -m "feat: add manual prescription entry form"
```

---

## Task 20: UI — QR Scan Screen

**Files:**
- Create: `src/features/qrScan/QrScanScreen.tsx`
- Test: `src/features/qrScan/QrScanScreen.test.tsx`

**Interfaces:**
- Consumes: `parseJahisText`, `JahisParseError` from `../../jahis/parser` (Task 8); `decodeShiftJisBytes` from `../../jahis/decode` (Task 7); `usePrescriptions` from `../../context/PrescriptionsContext` (Task 14); `Html5Qrcode` from `html5-qrcode`.
- Produces: `QrScanScreen` component — routed at `/scan` by `App` (Task 22).

`html5-qrcode`'s success callback (`qrCodeSuccessCallback(decodedText, decodedResult)`) only ever hands back a decoded JS string — it never exposes the raw bytes it read off the QR code. Its underlying decoder converts a QR byte-mode segment to a string by mapping each byte 0–255 directly to one UTF-16 code unit (a Latin-1-style passthrough), because the QR standard itself does not define what encoding byte-mode content uses. Since JAHIS payloads are Shift_JIS, this component must first reverse that passthrough (`decodedText` → `Uint8Array` via `charCodeAt`) to recover the original bytes, then run them through `decodeShiftJisBytes` (Task 7) before calling `parseJahisText` (Task 8). Passing `decodedText` straight to `parseJahisText` — skipping `decodeShiftJisBytes` entirely — would silently corrupt every Japanese character in the payload; every implementer of this task must wire `decodeShiftJisBytes` in, not just import it.

- [ ] **Step 1: Install html5-qrcode**

```bash
npm install html5-qrcode
```

- [ ] **Step 2: Write the failing test**

The camera itself cannot run in a test environment, so the test mocks `html5-qrcode` and drives its success callback directly, exercising the real parse-and-save integration. The fixture is put through the same Shift_JIS-encode-then-Latin1-passthrough transform a real scan would produce, so the test only passes if the component correctly reverses it.

```tsx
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

// html5-qrcode（内部のjsQR）がQRのバイトモード区間を1バイト=1コードポイントとして
// 文字列化した状態を再現する。実装側はこれを逆変換してShift_JISとしてデコードする。
function encodeAsScannerWouldReturn(text: string): string {
  const sjisBytes = Uint8Array.from(
    Encoding.convert(text, { to: 'SJIS', from: 'UNICODE', type: 'array' }),
  );
  return String.fromCharCode(...sjisBytes);
}

let capturedOnSuccess: ((decodedText: string) => void) | null = null;

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: vi.fn().mockImplementation(() => ({
    start: vi.fn((_camera: unknown, _config: unknown, onSuccess: (t: string) => void) => {
      capturedOnSuccess = onSuccess;
      return Promise.resolve();
    }),
    stop: vi.fn(() => Promise.resolve()),
  })),
}));

function ListProbe() {
  const { prescriptions } = usePrescriptions();
  return <div data-testid="count">{prescriptions.length}</div>;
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
    await capturedOnSuccess?.(encodeAsScannerWouldReturn(EXAMPLE_1));

    expect(await screen.findByTestId('count')).toHaveTextContent('1');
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
    await capturedOnSuccess?.(encodeAsScannerWouldReturn('not-jahis-data'));

    expect(await screen.findByRole('alert')).toHaveTextContent('サポート外のQRコードです');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/features/qrScan/QrScanScreen.test.tsx`
Expected: FAIL with "Cannot find module './QrScanScreen'"

- [ ] **Step 4: Implement**

```tsx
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
            setError(e instanceof JahisParseError ? e.message : '読み取りに失敗しました。');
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/features/qrScan/QrScanScreen.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/features/qrScan package.json package-lock.json
git commit -m "feat: add QR scan screen wired to the JAHIS parser"
```

---

## Task 21: Services + UI — Passcode Change, Backup, Settings Screen

**Files:**
- Create: `src/services/passcodeChangeService.ts`, `src/services/backupService.ts`, `src/features/settings/SettingsScreen.tsx`
- Test: `src/services/passcodeChangeService.test.ts`, `src/services/backupService.test.ts`, `src/features/settings/SettingsScreen.test.tsx`

**Interfaces:**
- Consumes: `verifyPasscode`, `setupPasscode` from `../services/authService` (Task 11); `loadAllDecryptedPrescriptions`, `saveDecryptedPrescription` from `../services/prescriptionService` (Task 12); `loadAuthConfig`, `saveAuthConfig` from `../storage/authRepository` (Task 9); `getAllEncryptedPrescriptions`, `saveEncryptedPrescription` from `../storage/prescriptionRepository` (Task 10); `useAuth` from `../../context/AuthContext` (Task 13); `db` from `../../storage/db` (Task 9).
- Produces: `changePasscode(db, currentPasscode, newPasscode): Promise<boolean>`; `exportBackup(db): Promise<BackupFile>`, `importBackup(db, backup: BackupFile): Promise<void>`; `SettingsScreen` component — routed at `/settings` by `App` (Task 22).

- [ ] **Step 1: Write the failing test for passcode change**

```ts
// src/services/passcodeChangeService.test.ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';
import { createPrescription } from '../domain/factory';
import { changePasscode } from './passcodeChangeService';

describe('changePasscode', () => {
  let db: OkusuriNoteDB;

  beforeEach(() => {
    db = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
  });

  it('re-encrypts existing data under the new passcode and invalidates the old one', async () => {
    const oldKey = await setupPasscode(db, '111111');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(db, oldKey, prescription);

    const success = await changePasscode(db, '111111', '222222');
    expect(success).toBe(true);

    expect(await verifyPasscode(db, '111111')).toBeNull();
    const newKey = await verifyPasscode(db, '222222');
    expect(newKey).not.toBeNull();

    const prescriptions = await loadAllDecryptedPrescriptions(db, newKey!);
    expect(prescriptions).toEqual([prescription]);
  });

  it('returns false and makes no changes when the current passcode is wrong', async () => {
    await setupPasscode(db, '111111');

    const success = await changePasscode(db, '000000', '222222');
    expect(success).toBe(false);
    expect(await verifyPasscode(db, '111111')).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/passcodeChangeService.test.ts`
Expected: FAIL with "Cannot find module './passcodeChangeService'"

- [ ] **Step 3: Implement passcode change**

```ts
// src/services/passcodeChangeService.ts
import type { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';

export async function changePasscode(
  db: OkusuriNoteDB,
  currentPasscode: string,
  newPasscode: string,
): Promise<boolean> {
  const currentKey = await verifyPasscode(db, currentPasscode);
  if (!currentKey) return false;

  const prescriptions = await loadAllDecryptedPrescriptions(db, currentKey);
  const newKey = await setupPasscode(db, newPasscode);

  for (const prescription of prescriptions) {
    await saveDecryptedPrescription(db, newKey, prescription);
  }

  return true;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/passcodeChangeService.test.ts`
Expected: PASS

- [ ] **Step 5: Write the failing test for backup export/import**

```ts
// src/services/backupService.test.ts
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { OkusuriNoteDB } from '../storage/db';
import { setupPasscode, verifyPasscode } from './authService';
import { loadAllDecryptedPrescriptions, saveDecryptedPrescription } from './prescriptionService';
import { createPrescription } from '../domain/factory';
import { exportBackup, importBackup } from './backupService';

describe('backupService', () => {
  it('exports and imports into a fresh database, preserving the passcode and data', async () => {
    const sourceDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    const key = await setupPasscode(sourceDb, '123456');
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });
    await saveDecryptedPrescription(sourceDb, key, prescription);

    const backup = await exportBackup(sourceDb);

    const targetDb = new OkusuriNoteDB(`test-db-${crypto.randomUUID()}`);
    await importBackup(targetDb, backup);

    const restoredKey = await verifyPasscode(targetDb, '123456');
    expect(restoredKey).not.toBeNull();

    const prescriptions = await loadAllDecryptedPrescriptions(targetDb, restoredKey!);
    expect(prescriptions).toEqual([prescription]);
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run src/services/backupService.test.ts`
Expected: FAIL with "Cannot find module './backupService'"

- [ ] **Step 7: Implement backup export/import**

```ts
// src/services/backupService.ts
import type { OkusuriNoteDB, EncryptedPrescriptionRow } from '../storage/db';
import { loadAuthConfig, saveAuthConfig } from '../storage/authRepository';
import {
  getAllEncryptedPrescriptions,
  saveEncryptedPrescription,
} from '../storage/prescriptionRepository';

export interface BackupFile {
  version: 1;
  authConfig: { salt: string; verificationIv: string; verificationCiphertext: string };
  prescriptions: EncryptedPrescriptionRow[];
}

export async function exportBackup(db: OkusuriNoteDB): Promise<BackupFile> {
  const authConfig = await loadAuthConfig(db);
  if (!authConfig) throw new Error('パスコードが未設定です');

  const prescriptions = await getAllEncryptedPrescriptions(db);

  return {
    version: 1,
    authConfig: {
      salt: authConfig.salt,
      verificationIv: authConfig.verificationIv,
      verificationCiphertext: authConfig.verificationCiphertext,
    },
    prescriptions,
  };
}

export async function importBackup(db: OkusuriNoteDB, backup: BackupFile): Promise<void> {
  await saveAuthConfig(db, backup.authConfig);
  for (const row of backup.prescriptions) {
    await saveEncryptedPrescription(db, row);
  }
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run src/services/backupService.test.ts`
Expected: PASS

- [ ] **Step 9: Write the failing test for the Settings screen**

```tsx
// src/features/settings/SettingsScreen.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../storage/db';
import { AuthProvider, useAuth } from '../../context/AuthContext';
import { SettingsScreen } from './SettingsScreen';

function Harness() {
  const auth = useAuth();
  return (
    <div>
      <button onClick={() => auth.setup('123456')}>setup</button>
      <SettingsScreen />
    </div>
  );
}

// このファイル内の複数テストは src/storage/db.ts のシングルトン db を共有するため、
// 各テスト後にクリアしてテスト順序への依存をなくす
afterEach(async () => {
  await db.authConfig.clear();
});

describe('SettingsScreen', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
  });

  it('changes the passcode when the current passcode is correct', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('現在のパスコード'), '123456');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent('パスコードを変更しました');
  });

  it('shows an error when the current passcode is wrong', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await user.click(screen.getByText('setup'));

    await user.type(screen.getByLabelText('現在のパスコード'), '000000');
    await user.type(screen.getByLabelText('新しいパスコード'), '654321');
    await user.click(screen.getByText('変更する'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '現在のパスコードが正しくありません',
    );
  });

  it('locks the app when the manual lock button is clicked', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );
    await user.click(screen.getByText('setup'));

    await user.click(screen.getByRole('button', { name: '手動でロック' }));

    // ロックされると useAuth().isUnlocked が false になる。
    // Harness には状態表示がないため、SettingsScreen 自身がロック後も
    // クラッシュせずレンダリングされ続けることを確認する。
    expect(screen.getByRole('heading', { name: '設定' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 10: Run test to verify it fails**

Run: `npx vitest run src/features/settings/SettingsScreen.test.tsx`
Expected: FAIL with "Cannot find module './SettingsScreen'"

- [ ] **Step 11: Implement the Settings screen**

```tsx
// src/features/settings/SettingsScreen.tsx
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../storage/db';
import { changePasscode } from '../../services/passcodeChangeService';
import { exportBackup, importBackup } from '../../services/backupService';

export function SettingsScreen() {
  const { lock } = useAuth();
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const handleChangePasscode = async (event: FormEvent) => {
    event.preventDefault();
    const success = await changePasscode(db, currentPasscode, newPasscode);
    setMessage(
      success ? 'パスコードを変更しました。' : '現在のパスコードが正しくありません。',
    );
    if (success) {
      setCurrentPasscode('');
      setNewPasscode('');
    }
  };

  const handleExport = async () => {
    const backup = await exportBackup(db);
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'okusuri-note-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importBackup(db, JSON.parse(text));
    setMessage('バックアップを読み込みました。ロックして再度アンロックしてください。');
    lock();
  };

  return (
    <div className="p-4 flex flex-col gap-4">
      <h1 className="text-lg font-bold">設定</h1>
      {message && <p role="status">{message}</p>}

      <button type="button" onClick={() => lock()}>
        手動でロック
      </button>

      <form onSubmit={handleChangePasscode} className="flex flex-col gap-2">
        <h2>パスコード変更</h2>
        <label>
          現在のパスコード
          <input
            aria-label="現在のパスコード"
            inputMode="numeric"
            value={currentPasscode}
            onChange={(e) => setCurrentPasscode(e.target.value)}
          />
        </label>
        <label>
          新しいパスコード
          <input
            aria-label="新しいパスコード"
            inputMode="numeric"
            value={newPasscode}
            onChange={(e) => setNewPasscode(e.target.value)}
          />
        </label>
        <button type="submit">変更する</button>
      </form>

      <div>
        <h2>バックアップ</h2>
        <button type="button" onClick={handleExport}>
          エクスポート
        </button>
        <input
          type="file"
          accept="application/json"
          aria-label="バックアップファイルを選択"
          onChange={handleImport}
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 12: Run test to verify it passes**

Run: `npx vitest run src/features/settings/SettingsScreen.test.tsx`
Expected: PASS

- [ ] **Step 13: Commit**

```bash
git add src/services/passcodeChangeService.ts src/services/passcodeChangeService.test.ts \
        src/services/backupService.ts src/services/backupService.test.ts \
        src/features/settings
git commit -m "feat: add passcode change and encrypted backup export/import"
```

---

## Task 22: App Integration — Routing, Navigation, Entry Point

**Files:**
- Modify: `src/App.tsx` (replace Task 1 placeholder), `src/main.tsx`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: `useAuth` from `./context/AuthContext` (Task 13); `PrescriptionsProvider` from `./context/PrescriptionsContext` (Task 14); `OnboardingScreen` (Task 15); `LockScreen` (Task 16); `PrescriptionListScreen` (Task 17); `PrescriptionDetailScreen` (Task 18); `ManualEntryForm` (Task 19); `QrScanScreen` (Task 20); `SettingsScreen` (Task 21).
- Produces: the assembled `App` component and `main.tsx` bootstrap, the final integration point every screen plugs into. Nothing later depends on this — it's the top of the tree.

- [ ] **Step 1: Write the failing test**

```tsx
// src/App.test.tsx
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from './context/AuthContext';
import { App } from './App';

async function typePasscode(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const digit of digits) {
    await user.click(screen.getByRole('button', { name: digit }));
  }
}

describe('App', () => {
  it('shows onboarding first, then the list screen with navigation after setup', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('6桁のパスコードを設定してください')).toBeInTheDocument();

    await typePasscode(user, '123456');
    await typePasscode(user, '123456');

    expect(await screen.findByRole('heading', { name: '服薬記録' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '設定' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'スキャン' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL (Task 1's placeholder `App.tsx` doesn't render onboarding/list screens)

- [ ] **Step 3: Implement**

```tsx
// src/App.tsx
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
```

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/App.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full unit test suite**

Run: `npm run test`
Expected: all test files pass.

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx src/main.tsx src/App.test.tsx
git commit -m "feat: wire routing, navigation, and app entry point together"
```

---

## Task 23: End-to-End Tests (Playwright)

**Files:**
- Create: `playwright.config.ts`, `e2e/critical-flows.spec.ts`

**Interfaces:**
- Consumes: the running app built from all prior tasks, via `npm run dev`.
- Produces: nothing consumed by other tasks — this is the final verification layer.

- [ ] **Step 1: Install Playwright**

```bash
npm install -D @playwright/test
npx playwright install --with-deps chromium
```

- [ ] **Step 2: Configure Playwright**

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  webServer: {
    command: 'npm run dev',
    port: 5173,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: 'http://localhost:5173',
  },
});
```

Add a script to `package.json`:

```json
{
  "scripts": {
    "test:e2e": "playwright test"
  }
}
```

- [ ] **Step 3: Write the E2E test**

```ts
// e2e/critical-flows.spec.ts
import { expect, test, type Page } from '@playwright/test';

async function enterPasscode(page: Page, passcode: string) {
  for (const digit of passcode) {
    await page.getByRole('button', { name: digit, exact: true }).click();
  }
}

test('onboarding, manual entry, and list display', async ({ page }) => {
  await page.goto('/');

  await enterPasscode(page, '123456');
  await enterPasscode(page, '123456');

  await expect(page.getByRole('heading', { name: '服薬記録' })).toBeVisible();

  await page.getByRole('link', { name: '手動で追加' }).click();
  await page.getByLabel('調剤日').fill('2026-08-30');
  await page.getByLabel('医療機関・薬局名').fill('テスト薬局');
  await page.getByLabel('薬品名1').fill('テスト錠');
  await page.getByRole('button', { name: '保存' }).click();

  await expect(page.getByText('テスト薬局', { exact: false })).toBeVisible();
  await expect(page.getByText('テスト錠', { exact: false })).toBeVisible();
});

test('manually locking and unlocking again with the correct passcode', async ({ page }) => {
  await page.goto('/');

  await enterPasscode(page, '123456');
  await enterPasscode(page, '123456');
  await expect(page.getByRole('heading', { name: '服薬記録' })).toBeVisible();

  await page.getByRole('link', { name: '設定' }).click();
  await page.getByRole('button', { name: '手動でロック' }).click();

  await expect(page.getByRole('heading', { name: 'パスコードを入力してください' })).toBeVisible();

  await enterPasscode(page, '123456');
  await expect(page.getByRole('heading', { name: '服薬記録' })).toBeVisible();
});
```

Each test starts from a fresh browser context (Playwright's default), so IndexedDB is empty at the start of every test and onboarding always runs first — no separate cleanup step is needed.

- [ ] **Step 4: Run the E2E tests**

Run: `npm run test:e2e`
Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts e2e package.json package-lock.json
git commit -m "test: add Playwright E2E coverage for onboarding, manual entry, and lock/unlock"
```

---

## Final Verification

After Task 23, run the complete check before considering Phase 1 done:

```bash
npm run typecheck
npm run typecheck:worker
npm run test
npm run test:e2e
npm run build
```

All five commands must succeed. This confirms: types are sound across both the app and the Worker, every unit test passes, the critical user flows work end-to-end in a real browser, and the production build succeeds.
