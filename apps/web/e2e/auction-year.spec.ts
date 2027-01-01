/**
 * @module 책임: 공고 상세의 `최근 1년` 칸이 고른 사업장의 한 해를 홈과 같은 수로 말하는지, 고른 달과 묶음이 접었다 펴도 남는지, 견줄 공고가 없거나 일부를 못 읽은 때를
 * 0건과 구분해 말하는지 확인한다(#1547). 숫자는 따로 적은 규칙(`support/home/recount.ts`)으로 다시 센다. 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  NOTICE,
  opened,
  openNotice,
  pickStanding,
  sheet,
  tile,
  toggle
} from './support/auction-board/board-page';
import { stopRewriting } from './support/home/home-intake';
import { frame, openHome, settled, watchShifts } from './support/home/home-page';
import { enteredBy, items, recountMethod, sourceOf } from './support/home/recount';

test.use({ viewport: { width: 1366, height: 768 } });
test.afterEach(stopRewriting);

const METHODS = '**/api/v1/me/value-method-wins*';
const wins = (page: Page) => tile(page, 'rec').locator('[data-slot="tile-facts"] dd');
const months = (page: Page) => tile(page, 'rec').locator('[data-slot="year-month"]');
const line = (page: Page, name: string) =>
  sheet(page)
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name, exact: true }) });
const yearOf = (businessId: string) =>
  recountMethod(enteredBy(sourceOf(10), [businessId]), 'selected');

test('고른 사업장의 내 낙찰과 eatbid 값이었다면의 낙찰이 원천과 같고, 홈에서 그 사업장을 고른 수와도 같다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  for (const [businessId, name] of [
    ['301', '해오름푸드'],
    ['302', '들꽃축산']
  ] as const) {
    await pickStanding(page, name);
    const { mine, won, compared } = yearOf(businessId);
    await expect(wins(page)).toHaveText([items(mine), items(won)]);
    await expect(tile(page, 'rec')).toContainText(`${name} 최근 1년`);
    await expect(tile(page, 'rec')).toContainText(`비교한 공고 ${items(compared)} 기준`);
  }
  const { mine, won } = yearOf('302');
  await openHome(page, { search: '?open=missed&biz=302' });
  await expect(
    frame(page, 'missed').locator('[data-slot="tile-side"] [data-slot="tile-facts"] dd')
  ).toHaveText([items(mine), items(won)]);
});

test('접힌 막대에서 누른 달로 펼쳐지고, 사업장을 바꾸거나 접었다 펴도 그달이 남으며 화면이 밀리지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  const month = months(page).nth(8);
  const said = /(\d+)월 내 낙찰 (\d+건), eatbid 값이었다면 (\d+건)/.exec(await month.innerText())!;
  await month.hover();
  await page.mouse.down();
  await page.mouse.up();
  await opened(page, 'rec');
  await expect(wins(page)).toHaveText([said[2]!, said[3]!]);
  const title = sheet(page).getByRole('heading');
  await expect(title).toHaveText(new RegExp(`^사업장마다 20\\d{2}년 ${said[1]}월$`));
  await expect(line(page, '해오름푸드').getByRole('cell')).toContainText(['', said[2]!, said[3]!]);

  // 금액은 오른쪽에 맞춰 서므로 자릿수가 바뀌면 왼쪽 끝만 옮겨 간다. 다른 것을 밀지 않는다.
  const shifts = await watchShifts(page, {
    countAfterInput: true,
    except: '[data-slot="year-amounts"] dd'
  });
  await line(page, '온누리미트').click();
  await expect(tile(page, 'rec')).toContainText('온누리미트 최근 1년');
  await expect(line(page, '온누리미트').getByRole('button')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await settled(page);
  const cells = await line(page, '온누리미트').getByRole('cell').allInnerTexts();
  await expect(wins(page)).toHaveText(cells.slice(1, 3));
  expect(await shifts()).toBe(0);
  const chart = tile(page, 'rec').locator('[data-slot="year-chart"]');
  const stood = await chart.boundingBox();
  await line(page, '예그린푸드시스템').click();
  await expect(tile(page, 'rec')).toContainText('예그린푸드시스템 최근 1년');
  await settled(page);
  expect(await chart.boundingBox(), '이름이 긴 사업장을 골라도 막대가 그 자리에 선다').toEqual(
    stood
  );
  await line(page, '온누리미트').click();
  await expect(wins(page)).toHaveText(cells.slice(1, 3));

  await sheet(page)
    .getByText(/^이 학교 \d+건$/)
    .click();
  await expect(title).toHaveText(/^이 학교/);
  await page.keyboard.press('Escape');
  await settled(page);
  await toggle(page, 'rec').click();
  await opened(page, 'rec');
  await expect(title).toHaveText(/^이 학교/);
  await sheet(page)
    .getByText(/^사업장 10곳$/)
    .click();
  await expect(title).toHaveText(new RegExp(`${said[1]}월$`));
  await expect(wins(page)).toHaveText(cells.slice(1, 3));
});

test('사업장이 한 곳이면 고를 단추 없이 이 학교에 넣은 공고가 서고, 넣은 공고가 없는 사업장은 전국 값과 견준다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { account: '1', open: 'rec' });
  await expect(sheet(page).getByRole('radio')).toHaveCount(0);
  await expect(sheet(page).getByRole('heading')).toHaveText(/^이 학교에 넣은 육류 공고 \d+건$/);
  await expect(sheet(page)).toContainText(/최근 2년 동안 내 낙찰 \d+건, eatbid 값이었다면 \d+건/);

  await openNotice(page, NOTICE.upcoming, { account: '14', open: 'rec' });
  await line(page, '여울목수산').click();
  await sheet(page)
    .getByText(/^이 학교 \d+건$/)
    .click();
  await expect(sheet(page)).toContainText(
    '최근 2년 동안 여울목수산이 넣은 공고가 없어 전국 값과 실제 낙찰을 비교해요'
  );
  await expect(sheet(page).getByRole('columnheader', { name: '전국 값' })).toBeVisible();
});

test('비교할 공고가 없는 사업장은 0건이라 하지 않고 기록이 없다고 말한다', async ({ page }) => {
  await openNotice(page, NOTICE.upcoming, { account: '3-zero' });
  const said = async () => {
    await expect(tile(page, 'rec')).toContainText('기록 없음');
    await expect(tile(page, 'rec')).toContainText('eatbid 값과 비교할 공고가 아직 없어요');
  };
  await said();
  await toggle(page, 'rec').click();
  await opened(page, 'rec');
  await said();
  await expect(line(page, '해오름푸드').getByRole('cell')).toHaveText(['–', '–', '–', '–']);
});

test('사업장 표는 이름부터 서고 숫자는 받는 대로 차며, 한 곳을 못 읽으면 다시 시도할 수 있다', async ({
  page
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let cut = true;
  await page.route(METHODS, async (route) => {
    const asked = new URL(route.request().url()).searchParams.get('businessId');
    if (asked === '303') {
      await held;
      if (cut) return route.fulfill({ status: 503 });
    }
    return route.fallback();
  });
  await openNotice(page, NOTICE.upcoming, { account: '3' });
  await toggle(page, 'rec').click();
  const late = line(page, '맑은샘식품');
  await expect(line(page, '들꽃축산').getByRole('cell').first()).toHaveText(/건$/);
  await expect(late.locator('[data-slot="skeleton"]')).toHaveCount(4);
  await expect(late).not.toContainText(/\d/);

  release();
  const retry = sheet(page).getByRole('button', { name: '다시 시도' });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  await expect(wins(page).first()).toHaveText(
    items(recountMethod(enteredBy(sourceOf(3), ['301']), 'selected').mine)
  );
  cut = false;
  await retry.click();
  await expect(late.getByRole('cell').first()).toHaveText(/건$/);
});
