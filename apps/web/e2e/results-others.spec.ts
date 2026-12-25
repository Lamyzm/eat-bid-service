/** @module 책임: `내 지역 최근 30일 낙찰`(`/results/others`)가 지난 30일 낙찰 총수와 낙찰 업체 실명을 보이고 줄을 더 펼치는지 확인한다. 이 화면을 걷는 일은 #1185가 맡는다. */
import { expect, test } from '@playwright/test';

import { expectOneAnswerNumber } from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({
  storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`),
  viewport: { width: 1366, height: 900 }
});

test('내 지역 최근 30일 낙찰는 지난 30일 낙찰 총수와 낙찰 업체 실명을 보이고 30줄씩 더 펼친다', async ({
  page
}) => {
  await page.goto('/results/others');
  await expect(page.getByText('지난 30일 낙찰')).toBeVisible();
  await expect(page.getByText(/개찰일 기준 지난 30일 · /)).toBeVisible();
  const table = page.getByRole('table', { name: '내 지역 최근 30일 낙찰' });
  const rows = table.locator('[data-slot="award-row"]');
  await expect(rows).toHaveCount(30);
  await expect(table.getByText('가온축산(주)').first()).toBeVisible();
  await expect(table.getByRole('columnheader', { name: '참여' })).toBeVisible();
  await expect(rows.locator('.awards-cell-part').first()).toHaveText(/^\d+곳$/, {
    useInnerText: true
  });
  await page.getByRole('button', { name: '30건 더 보기 (30/164)' }).click();
  await expect(rows).toHaveCount(60);
  await expectOneAnswerNumber(page);
});
