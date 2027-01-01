/**
 * @module 책임: 통화 화면(`/admin/firms/[id]/calls/[callId]`)에서 전화를 시작해 결과를 저장하고 다음 업체로 넘어가는 길이 이어지는지, 번호 출처가 비어 있거나
 * 다른 담당자의 통화일 때 대본을 먼저 보이지 않는지, 적던 것과 다른 담당자가 바꾼 것을 말없이 잃지 않는지 브라우저에서 검사한다(#1693).
 */
import { operatorFirmSalesV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { watchShifts } from './support/layout-shifts';
import { AS_CALLER, ids, lines, main, openCallList, tiles } from './support/operator-call/pages';
import {
  FIRMS_SESSION_COOKIE_VALUE,
  OTHER_CALLER_SESSION_COOKIE_VALUE
} from './support/operator-firm-list-fixture';
import { collectConsoleErrors } from './support/screen-checks';
import { signedInStorageState } from './support/session-fixture';

test.use(AS_CALLER);

// 통화와 번호는 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const callOf = (id: string) => new RegExp(`/admin/firms/${id}/calls/\\d+$`, 'u');
const firmName = (page: Page) => main(page).getByRole('heading', { level: 1 });
const button = (page: Page, name: string | RegExp) => main(page).getByRole('button', { name });
const result = (page: Page) => main(page).getByRole('form', { name: '통화 결과 저장' });

/** 목록의 첫 업체다. 번호가 있고 담당자 1이 맡았다. */
async function startFirst(page: Page): Promise<string> {
  await openCallList(page);
  const id = (await ids(page))[0]!;
  await tiles(page).getByRole('button', { name: '전화하기' }).click();
  await expect(page).toHaveURL(callOf(id));
  await hydrated(button(page, '통화 끝'));
  return id;
}

const setPhone = (page: Page, id: string, data: Readonly<Record<string, unknown>>) =>
  page.request.put(
    operatorFirmSalesV1Operations.setOperatorFirmPhone.openApiPath.replace('{supplierPartyId}', id),
    { data }
  );

test('통화 결과를 저장하면 다음 업체와 이어서 통화하고 끝낸 업체는 전화할 곳에서 빠진다', async ({
  page
}) => {
  const first = await startFirst(page);
  // 통화하는 동안에는 다른 화면으로 가는 메뉴를 두지 않는다.
  await expect(page.getByRole('navigation', { name: '운영 메뉴' })).toHaveCount(0);

  await button(page, '다음').click();
  await button(page, '다음').click();
  await expect(button(page, '다음')).toHaveCount(0);
  await button(page, '기록 보냄').click();
  await expect(result(page).getByRole('heading', { name: '통화 결과' })).toBeFocused();
  await expect(result(page).getByRole('radio', { name: '기록 보냄' })).toBeChecked();
  await expect(result(page)).toContainText('저장하면 전화할 곳에서 빠져요');

  const next = (await result(page).getByText('다음 업체').locator('span').textContent())!;
  await result(page).getByRole('button', { name: '저장하고 다음 업체로' }).click();
  await expect(page).not.toHaveURL(callOf(first));
  await expect(page).toHaveURL(/\/calls\/\d+$/u);
  await expect(firmName(page)).toHaveText(next.split(' · ')[0]!);

  // 뒤로 가기는 끝난 통화가 아니라 통화를 시작한 목록으로 간다.
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/firms(\?firm=\d+)?$/u);
  await expect(lines(page).filter({ visible: true }).first()).toBeVisible();
  await expect(main(page).locator(`li[data-firm="${first}"]`)).toHaveCount(0);
});

test('통화 결과를 고르지 않으면 저장하지 않고, 전화 거절이면 다시 연락할 날을 고를 수 없다', async ({
  page
}) => {
  await startFirst(page);
  await button(page, '통화 끝').click();
  await result(page).getByRole('button', { name: '저장하고 목록으로' }).click();
  await expect(result(page).getByText('통화 결과를 골라 주세요')).toBeVisible();

  await result(page).getByRole('radio', { name: '안 받음' }).click();
  await expect(result(page).getByRole('radio', { name: '내일' })).toBeChecked();
  await result(page).getByRole('radio', { name: '전화 거절' }).click();
  await expect(result(page).getByRole('radio', { name: '내일' })).toBeDisabled();
  await result(page).getByRole('button', { name: '저장하고 목록으로' }).click();
  await expect(page).toHaveURL(/\/admin\/firms(\?firm=\d+)?$/u);
});

test('번호 출처가 비어 있으면 대본보다 먼저 고르고, 고른 출처가 첫 글에 들어간다', async ({
  page
}) => {
  await openCallList(page);
  const id = (await ids(page))[0]!;
  await setPhone(page, id, { phoneNumber: '042-000-0200' });
  await startFirst(page);

  const source = main(page).getByRole('form', { name: '번호 출처 저장' });
  await expect(source).toContainText('042-000-0200');
  await expect(main(page).getByRole('group', { name: '통화 순서' })).toHaveCount(0);
  await source.getByRole('button', { name: '출처 저장' }).click();
  await expect(source.getByText('번호 출처를 골라 주세요')).toBeVisible();
  await source.getByRole('radio', { name: '카카오맵' }).click();
  await source.getByRole('button', { name: '출처 저장' }).click();

  await expect(main(page).getByText('카카오맵')).toBeVisible();
  await expect(source).toHaveCount(0);
});

test('적던 결과가 있으면 나가기 전에 묻고, 나가면 통화가 끝나 다시 전화할 수 있다', async ({
  page
}) => {
  const id = await startFirst(page);
  await button(page, '통화 끝').click();
  await result(page).getByRole('textbox', { name: '한 줄 메모' }).fill('지어낸 메모');
  await button(page, '나가기').click();
  const asking = page.getByRole('alertdialog', { name: '통화 결과를 저장하지 않았어요' });
  await asking.getByRole('button', { name: '계속 적기' }).click();
  await expect(asking).toBeHidden();
  await expect(result(page).getByRole('textbox', { name: '한 줄 메모' })).toHaveValue(
    '지어낸 메모'
  );

  await button(page, '나가기').click();
  // 창을 연 두 번 누르기의 둘째 누름은 버리므로 창이 닫힐 때까지 누른다.
  await expect(async () => {
    await asking.getByRole('button', { name: '저장하지 않고 나가기' }).click({ timeout: 1000 });
    await expect(asking).toBeHidden({ timeout: 500 });
  }).toPass();
  await expect(page).toHaveURL(new RegExp(`/admin/firms\\?firm=${id}$`, 'u'));
  await expect(tiles(page).getByRole('button', { name: '전화하기' })).toBeVisible();
});

test('통화 화면을 닫고 전화할 곳을 다시 열면 그 통화로 돌아갈 수 있다', async ({ page }) => {
  await startFirst(page);
  const call = page.url();
  await openCallList(page);
  await tiles(page).getByRole('link', { name: '통화 화면으로' }).click();
  await expect(page).toHaveURL(call);
});

test('다른 담당자의 통화와 이미 결과를 저장한 통화는 대본 대신 까닭을 보인다', async ({ page }) => {
  await openCallList(page);
  const onCall = (await lines(page).filter({ hasText: '통화 중' }).getAttribute('data-firm'))!;
  await page.goto(`/admin/firms/${onCall}/calls/8801`);
  await expect(main(page).getByText('다른 담당자의 통화예요')).toBeVisible();
  await expect(button(page, '통화 끝')).toHaveCount(0);

  await main(page).getByRole('link', { name: '전화할 곳으로' }).click();
  await expect(lines(page).filter({ visible: true }).first()).toBeVisible();
  const due = (await lines(page).filter({ hasText: '오늘 다시 연락' }).getAttribute('data-firm'))!;
  await page.goto(`/admin/firms/${due}/calls/8700`);
  await expect(main(page).getByText('이미 결과를 저장한 통화예요')).toBeVisible();
  await expect(main(page).getByText('저장된 결과: 나중에 다시')).toBeVisible();
});

test('고객이 있는 지역·품목의 업체는 전화하기 전에 묻는다', async ({ page }) => {
  await page.goto('/admin/firms/find?group=all&place=all');
  const taken = lines(page)
    .filter({ hasText: '고객 있음' })
    .filter({ has: page.getByRole('button', { name: /^담기/u }) })
    .first();
  const id = (await taken.getAttribute('data-firm'))!;
  await setPhone(page, id, { phoneNumber: '042-000-0300', source: { kind: 'website' } });
  await page.goto(`/admin/firms/${id}`);
  await hydrated(button(page, '전화하기'));
  await button(page, '전화하기').click();
  const dialog = page.getByRole('alertdialog', { name: '이미 고객이 있는 지역·품목이에요' });
  await expect(dialog.getByRole('button', { name: '전화하지 않기' })).toBeFocused();
  await expect(async () => {
    await dialog.getByRole('button', { name: '전화하기' }).click({ timeout: 1000 });
    await expect(dialog).toBeHidden({ timeout: 2000 });
  }).toPass();
  await expect(page).toHaveURL(callOf(id));
});

test('번호를 고치는 사이 다른 담당자가 바꾸면 덮어쓰지 않고 알린다', async ({ page }) => {
  await openCallList(page);
  const id = (await ids(page))[0]!;
  await page.goto(`/admin/firms/${id}`);
  const phone = main(page).getByRole('region', { name: '전화번호' });
  await hydrated(phone.getByRole('button', { name: '번호 고치기' }));
  await phone.getByRole('button', { name: '번호 고치기' }).click();
  await setPhone(page, id, { phoneNumber: '042-000-0400', source: { kind: 'website' } });
  await phone.getByRole('textbox', { name: '업체 전화번호' }).fill('042-000-0500');
  await phone.getByRole('button', { name: '번호 저장' }).click();
  await expect(page.locator('[data-slot=toast]')).toContainText(
    '다른 담당자가 번호를 먼저 바꿔서 저장하지 못했어요'
  );

  await page.reload();
  await expect(phone).toContainText('042-000-0400');
});

test('목록을 내려 둔 채 전화하기를 눌러도 통화 화면은 맨 위에서 시작한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCallList(page);
  const start = tiles(page).getByRole('button', { name: '전화하기' });
  await page.evaluate(() => window.scrollTo(0, 120));
  await start.click();
  await hydrated(button(page, '통화 끝'));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

for (const width of [390, 1366]) {
  test(`${width}px에서 차례와 상대 말을 이어 눌러도 읽는 글의 자리가 그대로이고 옆으로 넘치지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await startFirst(page);
    const spoken = main(page).locator('[data-tile-tone="blue"]').first();
    const boxOf = async () => {
      const { y, height } = (await spoken.boundingBox())!;
      return [Math.round(y), Math.round(height)];
    };
    const at = await boxOf();
    const shifted = await watchShifts(page, { countAfterInput: true });
    for (const name of [
      '다음',
      '시험 말 둘',
      '2번으로 돌아가기',
      '열한째로 쓰는 더 긴 시험 말이에요?'
    ])
      await main(page).getByRole('button', { name, exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await boxOf()).toEqual(at);
    expect(await shifted()).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
    ).toBeLessThanOrEqual(0);
  });
}

for (const [who, cookie] of [
  ['담당자 1', FIRMS_SESSION_COOKIE_VALUE],
  ['담당자 2', OTHER_CALLER_SESSION_COOKIE_VALUE]
] as const) {
  test.describe(`${who} 계정`, () => {
    test.use({ storageState: signedInStorageState('127.0.0.1', cookie) });

    test('통화 화면과 대본 화면을 처음 열 때 서버가 그린 것과 브라우저가 그린 것이 같고 오류가 없다', async ({
      page
    }) => {
      // 셸의 세션 hook이 읽는 주소다. 가짜 서버에 없어서 로그인하지 않은 답을 준다.
      await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
      const errors = collectConsoleErrors(page);
      await openCallList(page);
      // 이 통화는 담당자 2가 시작했다. 담당자 1에게는 까닭을 적은 화면이 보인다.
      const onCall = await lines(page).filter({ hasText: '통화 중' }).getAttribute('data-firm');
      await page.goto(`/admin/firms/${onCall}/calls/8801`);
      await expect(firmName(page)).toBeVisible();
      await page.waitForLoadState('load');
      await page.goto('/admin/firms/script');
      await hydrated(button(page, '고치기'));
      errors.expectNone();
    });
  });
}
