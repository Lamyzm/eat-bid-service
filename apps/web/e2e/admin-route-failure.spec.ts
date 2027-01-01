/**
 * @module 책임: 운영 화면(#450, 할 일 #701)의 서버 읽기가 예상 밖으로 실패하면 운영 route의 오류 경계가 그 화면 자리만 바꾸고, 운영 틀의
 * 왼쪽 메뉴와 위 머리 명령 검색(#475)은 그대로 남는지 검사한다. 실패는 fixture 서버가 그 operation에 503으로 답해 만든다.
 */
import { expect, test } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

const SCREENS = [
  { path: '/admin', heading: '할 일', failure: '할 일을 불러오지 못했어요' },
  { path: '/admin/customers', heading: '고객', failure: '고객 목록을 불러오지 못했어요' },
  { path: '/admin/customers/1', heading: '고객', failure: '고객을 불러오지 못했어요' },
  { path: '/admin/seats', heading: '자리', failure: '자리 목록을 불러오지 못했어요' },
  { path: '/admin/settings', heading: '설정', failure: '설정을 불러오지 못했어요' }
] as const;

for (const screen of SCREENS) {
  test(`${screen.path} 읽기가 503이면 화면 자리에 다시 시도를 그리고 운영 메뉴와 명령 검색은 남긴다`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(screen.path);

    await expect(page.getByRole('alert').filter({ hasText: screen.failure })).toBeVisible();
    await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
    await expect(page.getByRole('heading', { name: screen.heading, level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible();
    const menu = page.getByRole('navigation', { name: '운영 메뉴', exact: true });
    await expect(menu.getByRole('link', { name: '고객' })).toBeVisible();
    await expect(menu.getByRole('link', { name: '설정' })).toBeVisible();
  });
}
