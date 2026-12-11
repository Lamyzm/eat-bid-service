import { expect, test } from '@playwright/test';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';
const OUT = 'C:/Users/kano/AppData/Roaming/Claude/side-session-notes/local_bfd575d2-31a3-455e-9d5d-19639f78ae6d/820-shots';
test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });
test('찍기', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/work');
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();
  const row = page.locator('[data-slot="notice-row"] a').nth(1);
  await row.hover();
  await page.screenshot({ path: `${OUT}/work-1366-hover.png` });
  await page.keyboard.press('Tab');
  await row.focus();
  await page.screenshot({ path: `${OUT}/work-1366-focus.png` });
  await row.click();
  await page.waitForURL(/\/auctions\/\d+/);
  await page.screenshot({ path: `${OUT}/work-1366-after-click.png` });
});
