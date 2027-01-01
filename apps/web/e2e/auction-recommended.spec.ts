/**
 * @module 책임: 공고 상세의 `eatbid 추천`이 서버가 추천으로 준 값 하나로 서고, 값을 낸 방식의 이름과 다른 방식의 값이 화면과 보고서 어디에도 나오지 않는지 확인한다(#1523).
 * 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  header,
  NOTICE,
  opened,
  openNotice,
  pickStanding,
  sheet,
  tile,
  toggle,
  type DetailTileId
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

/** 값을 낸 방식의 이름이다. 글자 사이에 다른 글자가 붙은 업체 이름이나 공고번호는 세지 않는다. */
const METHOD_NAME = /(?<![A-Za-z0-9])(?:K2|V6|B0)(?![A-Za-z0-9])/;

/** 화면처럼 소수 셋째 자리에서 버린다. */
function digits(value: string): string {
  const [whole, fraction = ''] = value.split('.');
  return `${whole}.${fraction.slice(0, 3).padEnd(3, '0')}`;
}

/** 화면이 읽는 것과 같은 응답에서 이 공고의 추천과, 추천이 아닌 방식의 값을 따로 읽는다. */
async function serverValues(page: Page, businessId = '301') {
  const response = await page.request.get(
    `/api/v1/me/auction-model-values?auctionId=${NOTICE.opened}&businessId=${businessId}`
  );
  expect(response.ok()).toBe(true);
  const { businesses } = await response.json();
  const row = businesses[0].rows[0];
  const recommended = digits(row.replay.value.rate.value);
  const others: readonly string[] = row.models
    .flatMap((model: { state: string; rate: { value: string } }) =>
      model.state === 'value' ? [digits(model.rate.value)] : []
    )
    .filter((value: string) => value !== recommended);
  return { recommended, others };
}

async function open(page: Page, id: DetailTileId): Promise<void> {
  await toggle(page, id).click();
  await opened(page, id);
}

/** 펼친 `최근 1년` 칸의 오른쪽 판을 이 학교 공고의 표로 바꾼다. */
const openSchool = async (page: Page) => {
  await open(page, 'rec');
  await sheet(page)
    .getByText(/^이 학교 \d+건$/)
    .click();
  return sheet(page).getByRole('table');
};
const lineNames = (page: Page) =>
  tile(page, 'past')
    .getByRole('list', { name: '차트에 표시할 값' })
    .getByRole('button', { name: /^eatbid / });
const rosterOffers = (page: Page) =>
  tile(page, 'roster').getByRole('table').getByRole('row').filter({ hasText: 'eatbid' });

/** 달마다 고른 방식이 다르거나 사업장마다 값을 나누는 계정도 같은 화면을 본다. */
for (const { title, accountOf } of [
  { title: '늘 한 방식을 고른 계정', accountOf: () => '3' },
  { title: '달마다 고른 방식이 다른 계정', accountOf: () => '3-mixed' },
  {
    title: '사업장마다 값을 나누는 계정',
    accountOf: ({ testId, retry }: { testId: string; retry: number }) =>
      `3-split-${testId}x${retry}`
  }
])
  test(`${title}은 어느 칸을 펼쳐도 추천이 하나이고 방식 이름을 보지 않는다`, async ({
    page
  }, info) => {
    const screen = page.locator('#main-content');
    await openNotice(page, NOTICE.opened, { account: accountOf(info) });
    const { recommended, others } = await serverValues(page);
    expect(others.length).toBeGreaterThan(0);
    await expect(tile(page, 'rec').locator('[data-slot="tile-facts"] dt')).toHaveText([
      '내 낙찰',
      'eatbid 값이었다면'
    ]);
    await expect(screen).not.toContainText(METHOD_NAME);

    await open(page, 'past');
    await expect(lineNames(page)).toHaveCount(1);
    await expect(lineNames(page)).toHaveText('eatbid 추천');
    await expect(screen).not.toContainText(METHOD_NAME);

    const school = await openSchool(page);
    await expect(school.getByRole('columnheader').last()).toHaveText('eatbid 추천');
    const first = school.locator('tbody tr').first();
    await expect(first.locator('td').last()).toContainText(recommended);
    for (const value of others) await expect(first).not.toContainText(value);
    await expect(screen).not.toContainText(METHOD_NAME);

    await open(page, 'roster');
    await expect(rosterOffers(page)).toHaveCount(1);
    await expect(rosterOffers(page)).toContainText(recommended);
    await expect(screen).not.toContainText(METHOD_NAME);

    for (const id of ['region', 'firms'] as const) {
      await open(page, id);
      await expect(screen).not.toContainText(METHOD_NAME);
    }
  });

test('기준 사업장을 바꾸면 그 사업장이 받은 추천으로 바뀐다', async ({ page }) => {
  await openNotice(page, NOTICE.opened, { account: '3' });
  await pickStanding(page, '들꽃축산');
  const { recommended } = await serverValues(page, '302');
  const school = await openSchool(page);
  await expect(school.getByRole('columnheader', { name: '들꽃축산' })).toBeVisible();
  await expect(school.locator('tbody tr').first()).toContainText(recommended);
  await open(page, 'roster');
  await expect(rosterOffers(page)).toContainText(recommended);
});

test('보고서의 추천은 한 줄이고 방식 이름을 적지 않는다', async ({ page }) => {
  // 인쇄 창 대신 그 순간 종이에 선 글을 적어 둔다.
  await page.addInitScript(() => {
    window.print = () => {
      const report = document.querySelector('[data-slot="auction-report"]');
      Object.assign(window, {
        printed: {
          text: report?.textContent ?? '',
          heads: [...(report?.querySelectorAll('tbody th') ?? [])].map(
            (head) => head.textContent ?? ''
          )
        }
      });
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await openNotice(page, NOTICE.opened, { account: '3-mixed' });
  await header(page).getByRole('button', { name: '공고 정보' }).click();
  await page
    .getByRole('dialog', { name: '공고 정보' })
    .getByRole('button', { name: '보고서 내려받기' })
    .click();
  const printed = () =>
    page.evaluate(
      () =>
        (window as unknown as { printed?: { text: string; heads: readonly string[] } }).printed ??
        null
    );
  await expect
    .poll(async () => (await printed())?.heads.filter((name) => name.includes('추천')))
    .toEqual(['eatbid 추천']);
  expect((await printed())?.text).not.toMatch(METHOD_NAME);
});
