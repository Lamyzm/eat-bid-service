/**
 * @module 책임: 운영 화면 셋(#450)의 서버 읽기가 예상 밖으로 실패하면 운영 route의 오류 경계가 그 화면 자리만 바꾸고, 위 머리의 주 메뉴와
 * 운영 탭은 그대로 남는지 검사한다. 실패는 fixture 서버가 그 operation에 503으로 답해 만든다.
 */
import { expect, test } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

const SCREENS = [
  { path: '/admin/customers', heading: '고객', failure: '고객 목록을 불러오지 못했어요' },
  { path: '/admin/customers/1', heading: '고객', failure: '고객을 불러오지 못했어요' },
  { path: '/admin/settings', heading: '설정', failure: '설정을 불러오지 못했어요' }
] as const;

for (const screen of SCREENS) {
  test(`${screen.path} 읽기가 503이면 화면 자리에 다시 시도를 그리고 주 메뉴와 운영 탭은 남긴다`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(screen.path);

    await expect(page.getByRole('alert').filter({ hasText: screen.failure })).toBeVisible();
    await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
    await expect(page.getByRole('heading', { name: screen.heading, level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
    // 위 머리에는 `운영 메뉴`가 따로 있다. 이 검사는 운영 layout이 그리는 아래 탭(`운영`)이다.
    const tabs = page.getByRole('navigation', { name: '운영', exact: true });
    await expect(tabs.getByRole('link', { name: '고객' })).toBeVisible();
    await expect(tabs.getByRole('link', { name: '설정' })).toBeVisible();
  });
}
