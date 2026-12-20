/**
 * @module 책임: 운영 고객 한 명 화면(`/admin/customers/7`)의 사업장 표에서 `성적 보기`가 옛 성적 화면(`/review?firm=`)이 아니라 운영 업체
 * 성적 자리(`/admin/firms/[업체번호]/review`)로 가는지, 업체와 이어지지 않은 사업장 줄에는 그 링크가 없는지 검사한다(#1176). 고객과
 * 이용권은 fixture 서버의 합성 표본이다.
 */
import { expect, test } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

test('고객 사업장 표에서 업체와 이어진 사업장의 성적 보기를 누르면 그 업체의 운영 성적 화면이 열린다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  const businesses = page.getByRole('region', { name: '사업장' });
  await expect(businesses).toBeVisible();
  // 업체가 하나로 대조된 줄에만 링크가 있다. 이어지지 않은 사업장 줄에는 `성적 보기`가 없다.
  const link = businesses.getByRole('link', { name: '성적 보기' });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', '/admin/firms/7701/review');
  await link.click();
  await expect(page).toHaveURL(/\/admin\/firms\/7701\/review$/u);
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('가나식품');
});
