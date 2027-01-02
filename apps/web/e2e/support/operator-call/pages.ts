/** @module 책임: 전화할 곳, 업체 찾기, 통화 화면을 여는 법과 그 화면의 칸을 찾는 법을 통화 시험들에 똑같이 준다(#1689, #1693). */
import { operatorFirmCallV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, type Locator, type Page } from '@playwright/test';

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
/** 업체 한 곳 화면의 전화번호 판이다. */
export const phonePanel = (page: Page) =>
  main(page).getByRole('region', { name: '전화번호', exact: true });
/** 전화할 곳에서 번호가 없는 업체를 고르면 서는 번호 칸이다. */
export const phoneFinder = (page: Page) =>
  tiles(page).getByRole('region', { name: '전화번호 찾기' });
export const phoneCell = (inside: Locator, name: string) =>
  inside.getByRole('listitem', { name, exact: true });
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

export const callOf = (id: string) => new RegExp(`/admin/firms/${id}/calls/\\d+$`, 'u');
/** 전화할 곳이다. 방금 통화한 업체를 펼쳐 둔 주소도 함께 받는다. */
export const CALL_LIST = /\/admin\/firms(\?firm=\d+)?$/u;
/** 화면을 떠난 뒤에 뜨는 알림이다. 숨은 화면에 남은 안내와 섞이지 않게 자리로 찾는다. */
export const toast = (page: Page) => page.locator('[data-slot="toast"]');
export const button = (page: Page, name: string | RegExp) =>
  main(page).getByRole('button', { name, exact: true });
export const result = (page: Page) => main(page).getByRole('form', { name: '통화 결과 저장' });

/** 목록의 첫 업체와 통화를 시작한다. 번호가 있고 담당자 1이 맡은 업체다. */
export async function startFirst(page: Page): Promise<string> {
  await openCallList(page);
  const id = (await ids(page))[0]!;
  await tiles(page).getByRole('button', { name: '전화하기' }).click();
  await expect(page).toHaveURL(callOf(id));
  await hydrated(button(page, '통화 끝'));
  return id;
}

/**
 * 누르던 자리에 다른 단추가 들어오면 화면은 바로 이어 누른 것을 버린다. 사람처럼 잠깐 뒤 다시 누르도록 바라던 것이 보일 때까지 누른다.
 */
export async function pressUntil(target: Locator, done: () => Promise<void>): Promise<void> {
  await expect(async () => {
    await target.click({ timeout: 1000 });
    await done();
  }).toPass();
}
