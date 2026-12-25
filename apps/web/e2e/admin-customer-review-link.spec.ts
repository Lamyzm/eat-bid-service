/**
 * @module 책임: 운영 고객 한 명 화면(`/admin/customers/7`)의 사업장 표에서 `성적 보기`가 옛 성적 화면(`/review?firm=`)이 아니라 운영 업체
 * 성적 자리(`/admin/firms/[업체번호]/review`)로 가는지, 업체와 이어지지 않은 사업장 줄에는 그 링크가 없는지, 연락받을 번호 옆에
 * 고객이 남긴 이름이 보이는지 검사한다(#1176, #1090). 고객과 이용권은 fixture 서버의 합성 표본이다.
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

test('1366과 1920 폭에서 고객 사업장 표가 판 안에 들어와 성적 보기가 가로 스크롤 없이 다 보인다', async ({
  page
}) => {
  for (const width of [1366, 1920]) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/admin/customers/7');
    const businesses = page.getByRole('region', { name: '사업장' });
    await expect(businesses).toBeVisible();

    // 표 바깥 틀이 가로로 넘치면(scrollWidth > clientWidth) 가장 오른쪽 열의 링크가 스크롤 뒤로 잘린다. 표본의 가장 넓은 줄은
    // 긴 상호·같은 번호 고객·빼기 조치가 겹친 세 번째 사업장이다.
    const fit = await businesses
      .locator('[data-slot="table-container"]')
      .evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    expect(fit.scrollWidth, `폭 ${width}에서 표가 판보다 넓다`).toBeLessThanOrEqual(
      fit.clientWidth
    );

    const panel = await businesses.boundingBox();
    const link = await businesses.getByRole('link', { name: '성적 보기' }).boundingBox();
    expect(panel, `폭 ${width}에서 판을 못 찾음`).not.toBeNull();
    expect(link, `폭 ${width}에서 성적 보기를 못 찾음`).not.toBeNull();
    if (panel === null || link === null) continue;
    expect(link.x + link.width, `폭 ${width}에서 성적 보기가 판 오른쪽 밖`).toBeLessThanOrEqual(
      panel.x + panel.width
    );
  }
});

test('운영자는 연락받을 번호 옆에서 전화할 사람의 이름을 본다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/customers/7');
  const contact = page.locator('dl', { hasText: '연락받을 번호' });
  await expect(contact.getByText('홍길동', { exact: true })).toBeVisible();
  await expect(contact.getByText('010-0000-0000', { exact: true })).toBeVisible();
});
