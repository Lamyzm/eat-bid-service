/**
 * @module 책임: 공고 상세의 `eatbid 추천`이 서버가 추천으로 준 값 하나로 서는지 확인한다. 어느 방식과 같다고 서버가 말한 계정은 그 방식과 한 줄·한 단추로 합치고, 달마다 다른 계정은 달의
 * 방식을 보이고, 사업장마다 값을 나누는 계정은 어느 방식과도 합치지 않는다(#1510). 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  header,
  NOTICE,
  opened,
  openNotice,
  tile,
  toggle,
  type DetailTileId
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

interface ServerValues {
  readonly calculationVersion: string;
  /** 서버가 추천으로 준 값과 방식 셋의 값이다. 화면처럼 소수 셋째 자리까지다. */
  readonly recommended: string;
  readonly models: Readonly<Record<string, string>>;
}

const digits = (value: string) => Number(value).toFixed(3);

/** 화면이 읽는 것과 같은 응답에서 이 공고의 값을 따로 읽는다. */
async function serverValues(page: Page, businessId = '301'): Promise<ServerValues> {
  const response = await page.request.get(
    `/api/v1/me/auction-model-values?auctionId=${NOTICE.opened}&businessId=${businessId}`
  );
  expect(response.ok()).toBe(true);
  const { calculationVersion, businesses } = await response.json();
  const row = businesses[0].rows[0];
  return {
    calculationVersion,
    recommended: digits(row.replay.value.rate.value),
    models: Object.fromEntries(
      row.models.flatMap((model: { modelId: string; state: string; rate: { value: string } }) =>
        model.state === 'value' ? [[model.modelId, digits(model.rate.value)]] : []
      )
    )
  };
}

async function open(page: Page, id: DetailTileId): Promise<void> {
  await toggle(page, id).click();
  await opened(page, id);
}

/** 글을 한 칸 띄어 한 줄로 읽는다. */
const texts = async (list: Locator) =>
  (await list.allInnerTexts()).map((text) => text.replaceAll(/\s+/g, ' ').trim());

const chips = (page: Page) =>
  tile(page, 'rec').locator('[data-slot="tile-face"] ul').last().getByRole('listitem');
const eatbidLines = (page: Page) =>
  tile(page, 'past')
    .getByRole('list', { name: '차트에 표시할 값' })
    .getByRole('button', { name: /^eatbid / });
const summaryNames = (page: Page) =>
  tile(page, 'rec')
    .getByRole('table')
    .first()
    .getByRole('rowheader', { name: /^eatbid / });
const rosterValues = (page: Page) =>
  tile(page, 'roster').getByRole('table').getByRole('row').filter({ hasText: 'eatbid' });

test('늘 K2를 고른 계정은 추천과 K2가 한 단추, 한 줄이고 값은 서버가 추천으로 준 값이다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened, { account: '3' });
  const server = await serverValues(page);
  expect(server.recommended).toBe(server.models.k2);
  expect((await texts(chips(page))).map((text) => text.replace(/^\d+건? ?/, ''))).toEqual([
    '해오름푸드',
    'eatbid 추천 K2',
    'V6',
    'B0'
  ]);
  await expect(tile(page, 'past')).toContainText('eatbid 추천 K2');

  await open(page, 'past');
  expect(await texts(eatbidLines(page))).toEqual(['eatbid 추천 K2', 'eatbid V6', 'eatbid B0']);
  await expect(eatbidLines(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(eatbidLines(page).nth(1)).toHaveAttribute('aria-pressed', 'false');
  // 값표는 이름 자리가 좁다. 방식이 잘리지 않아야 한다.
  await expect(
    tile(page, 'past').locator('svg').getByText('추천 K2', { exact: true })
  ).toBeVisible();

  await open(page, 'rec');
  expect(await texts(summaryNames(page))).toEqual(['eatbid 추천 K2', 'eatbid V6', 'eatbid B0']);

  await open(page, 'roster');
  await expect(rosterValues(page)).toHaveCount(1);
  await expect(rosterValues(page)).toContainText('eatbid 추천 K2');
  await expect(rosterValues(page)).toContainText(server.recommended);
});

test('달마다 고른 방식이 다른 계정은 추천이 따로 서고 어느 달이 어느 방식인지 보인다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened, { account: '3-mixed' });
  expect((await texts(chips(page))).map((text) => text.replace(/^\d+건? ?/, ''))).toEqual([
    '해오름푸드',
    'eatbid 추천',
    'K2',
    'V6',
    'B0'
  ]);

  await open(page, 'past');
  expect(await texts(eatbidLines(page))).toEqual([
    'eatbid 추천',
    'eatbid K2',
    'eatbid V6',
    'eatbid B0'
  ]);

  await open(page, 'rec');
  expect(await texts(summaryNames(page))).toEqual([
    'eatbid 추천',
    'eatbid K2',
    'eatbid V6',
    'eatbid B0'
  ]);
  const sheet = tile(page, 'rec').getByRole('table').last();
  const cells = await texts(sheet.locator('tbody tr td:nth-last-child(4)'));
  const methods = cells.flatMap((text) => /\b(K2|V6)\b/.exec(text)?.[1] ?? []);
  expect(methods.length).toBeGreaterThan(5);
  // 최근 공고부터 선다. 최근 몇 달이 K2이고 그 앞은 모두 V6다.
  expect(methods[0]).toBe('K2');
  expect(methods.at(-1)).toBe('V6');
  expect(methods.lastIndexOf('K2')).toBeLessThan(methods.indexOf('V6'));
});

test('기준 사업장을 바꾸면 합친 방식도 그 사업장의 것으로 바뀐다', async ({ page }) => {
  await openNotice(page, NOTICE.opened, { account: '3-mixed' });
  await expect(chips(page)).toHaveCount(5);
  await page
    .getByRole('banner')
    .getByRole('button', { name: /해오름푸드/ })
    .click();
  await page.getByRole('radio', { name: /들꽃축산/ }).click();
  await expect(chips(page)).toHaveCount(4);
  await expect(chips(page).nth(1)).toContainText('eatbid 추천 V6');
});

test('추천의 방식을 못 읽었으면 합치지 않고, 다시 읽는 동안에도 값을 치우지 않는다', async ({
  page
}) => {
  let again: 'fail' | 'hold' = 'fail';
  const held = Promise.withResolvers<void>();
  const asked = { again: 0 };
  await openNotice(page, NOTICE.opened, { account: '3-mixed' });
  await page.route('**/api/v1/me/value-method-wins*', async (route) => {
    if (again === 'fail') return route.fulfill({ status: 400, json: {} });
    asked.again += 1;
    await held.promise;
    await route.continue();
  });
  await page
    .getByRole('banner')
    .getByRole('button', { name: /해오름푸드/ })
    .click();
  await page.getByRole('radio', { name: /들꽃축산/ }).click();
  await expect(chips(page)).toHaveCount(5);
  await expect(chips(page).nth(0)).toContainText('들꽃축산');

  again = 'hold';
  await open(page, 'past');
  await expect.poll(() => asked.again).toBeGreaterThan(0);
  expect(await texts(eatbidLines(page))).toEqual([
    'eatbid 추천',
    'eatbid K2',
    'eatbid V6',
    'eatbid B0'
  ]);

  held.resolve();
  await expect(eatbidLines(page)).toHaveCount(3);
  await expect(eatbidLines(page).first()).toHaveText(/eatbid 추천\s*V6/);
});

test('사업장마다 값을 나누는 계정은 추천이 나눈 값이고 어느 방식과도 합치지 않는다', async ({
  page
}, info) => {
  await openNotice(page, NOTICE.opened, { account: `3-split-${info.testId}x${info.retry}` });
  const server = await serverValues(page);
  expect(server.calculationVersion).toMatch(/\+past-split-1$/);
  expect(Object.values(server.models)).not.toContain(server.recommended);
  await expect(chips(page)).toHaveCount(5);

  await open(page, 'past');
  expect(await texts(eatbidLines(page))).toEqual([
    'eatbid 추천',
    'eatbid K2',
    'eatbid V6',
    'eatbid B0'
  ]);

  await open(page, 'rec');
  const sheet = tile(page, 'rec').getByRole('table').last();
  const row = sheet.locator('tbody tr').first();
  await expect(row.locator('td:nth-last-child(4)')).toContainText(server.recommended);
  await expect(row.locator('td:nth-last-child(4)')).not.toContainText(/K2|V6|B0/);
  await expect(row.locator('td:nth-last-child(3)')).toContainText(server.models.k2!);

  await open(page, 'roster');
  await expect(rosterValues(page).filter({ hasText: '추천' })).toContainText(server.recommended);
});

test('보고서는 달마다 다른 방식을 추천 줄 아래에 적고, 한 방식이면 줄 이름에 붙인다', async ({
  page
}) => {
  // 인쇄 창 대신 그 순간 종이에 선 표의 줄 이름을 적어 둔다.
  await page.addInitScript(() => {
    window.print = () => {
      const heads = document.querySelectorAll('[data-slot="auction-report"] tbody th');
      Object.assign(window, { printed: [...heads].map((head) => head.textContent ?? '') });
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  for (const { account, names } of [
    { account: '3', names: ['eatbid 추천 K2'] },
    { account: '3-mixed', names: ['eatbid 추천', '추천 방식'] }
  ]) {
    await openNotice(page, NOTICE.opened, { account });
    await header(page).getByRole('button', { name: '공고 정보' }).click();
    await page
      .getByRole('dialog', { name: '공고 정보' })
      .getByRole('button', { name: '보고서 내려받기' })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as unknown as { printed?: readonly string[] }).printed?.filter((name) =>
            name.includes('추천')
          )
        )
      )
      .toEqual(names);
  }
});
