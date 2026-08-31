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

  // Locking is a route-agnostic overlay: unlocking re-renders whatever route was
  // active when the lock triggered (here, /settings), not the app's default route.
  // Navigate back to the list explicitly to confirm the app is fully usable again.
  await expect(page.getByRole('heading', { name: '設定' })).toBeVisible();
  await page.getByRole('link', { name: '一覧' }).click();
  await expect(page.getByRole('heading', { name: '服薬記録' })).toBeVisible();
});
