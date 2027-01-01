/** @module 책임: 전화할 곳과 업체 찾기를 여는 법과 그 화면의 칸을 찾는 법을 통화 목록 시험 둘에 똑같이 준다(#1689). */
import { operatorFirmCallV1Operations } from '@eatbid/contracts/api/v1/operator';
import type { Page } from '@playwright/test';

import { hydrated } from '../hydrated';
import { FIRMS_SESSION_COOKIE_VALUE } from '../operator-firm-list-fixture';
import { signedInStorageState } from '../session-fixture';

/** 담당자 1로 들어간 PC다. */
export const AS_CALLER = {
  storageState: signedInStorageState('127.0.0.1', FIRMS_SESSION_COOKIE_VALUE),
  viewport: { width: 1366, height: 768 }
};

export const CALL_LIST_PATH = operatorFirmCallV1Operations.getOperatorCallList.openApiPath;

export const main = (page: Page) => page.locator('#main-content');
/** 옮겨 온 앞 화면이 숨은 채 남아 있어, 지금 보이는 업체만 잡는다. */
export const firmLine = (page: Page, id: string) =>
  main(page).locator(`li[data-firm="${id}"]`).filter({ visible: true });
export const lines = (page: Page) => main(page).locator('li[data-firm]');
export const tiles = (page: Page) => main(page).getByRole('region', { name: '고른 업체' });
export const callTab = (page: Page) =>
  main(page)
    .getByRole('navigation', { name: '업체 화면' })
    .getByRole('link', { name: '전화할 곳' });
export const ids = (page: Page) =>
  lines(page).evaluateAll((all) => all.map((line) => line.getAttribute('data-firm')));

export async function openCallList(page: Page, search = '') {
  await page.goto(`/admin/firms${search}`);
  await hydrated(lines(page).first());
}

export async function openFind(page: Page) {
  await page.goto('/admin/firms/find?group=all&place=all');
  await hydrated(lines(page).first());
}
