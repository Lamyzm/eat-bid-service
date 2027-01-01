/**
 * @module 책임: 상세의 지난 낙찰과 지역 낙찰률에 이번 공고의 값이 함께 서는지, 범례로 줄을 켜고 끄고 접었다 펴도 보던 조건이 남는지, 지금 연 공고의 표시가 다른 공고를 골라도
 * 남는지, 오래된 공고를 열면 앞뒤 공고가 함께 서는지 확인한다(#1547). 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { settled } from './support/home/home-page';
import {
  arriveRoster,
  header,
  NOTICE,
  opened,
  openNotice,
  pickedCell,
  pickStanding,
  pressTile,
  resetRoster,
  sheet,
  standingValue,
  tile,
  toggle
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

const figure = (page: Page, id: 'past' | 'region') =>
  tile(page, id).locator('[data-slot="tile-figure"]');
/** 값표가 말하는 공고의 열에 까는 흰 띠다. */
const band = (page: Page) => figure(page, 'past').locator('[data-slot="past-band"]');
const columns = (page: Page) => tile(page, 'past').getByRole('slider', { name: '공고 고르기' });
/** 맨 위 칸이 크게 적은, 고른 사업장의 값이다. */
async function standingDigits(page: Page): Promise<string> {
  const text = await standingValue(page).innerText();
  return /\d{2}\.\d{3}/.exec(text)![0];
}

test('개찰 전 공고는 지난 낙찰의 마지막 열과 지역 막대에 고른 사업장의 이번 값을 세우고 사업장을 따라 바뀐다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  for (const name of ['들꽃축산', '맑은샘식품']) {
    await pickStanding(page, name);
    const digits = await standingDigits(page);
    await expect(figure(page, 'past').getByText('이번', { exact: true })).toBeVisible();
    await expect(figure(page, 'past').getByText(digits, { exact: true })).toBeVisible();
    await expect(figure(page, 'region')).toContainText(digits);
  }
  await pressTile(page, 'region');
  await opened(page, 'region');
  await expect(
    sheet(page).getByRole('img', { name: /맑은샘식품 eatbid 추천 \d{2}\.\d{3}%/ })
  ).toBeVisible();
});

test('범례의 추천을 끄면 칸은 접힌 채 이번 추천이 사라지고, 펼친 칸에서도 꺼져 있다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  const offer = figure(page, 'past').getByText('eatbid 추천', { exact: true });
  const legend = tile(page, 'past').getByRole('button', { name: 'eatbid 추천' });
  await expect(offer).toBeVisible();
  await legend.click();
  await expect(legend).toHaveAttribute('aria-pressed', 'false');
  await expect(offer).toHaveCount(0);
  await expect(toggle(page, 'past')).toHaveAttribute('aria-expanded', 'false');

  await pressTile(page, 'past');
  await opened(page, 'past');
  await expect(
    tile(page, 'past')
      .getByRole('list', { name: '차트에 표시할 값' })
      .getByRole('button', { name: /^eatbid 추천/ })
  ).toHaveAttribute('aria-pressed', 'false');
});

test('이번 열을 고르면 명단 자리에 아직 나오지 않았다고 적고, 접었다 펴도 고른 열과 보기가 그대로다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { open: 'past' });
  await columns(page).focus();
  await page.keyboard.press('End');
  const heading = tile(page, 'past').getByRole('heading', { name: /이번 공고$/ });
  await expect(heading).toBeVisible();
  await expect(sheet(page)).toContainText('명단이 나오면 업체마다 넣은 값이 여기에 나와요');

  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await tile(page, 'past').getByRole('radio', { name: '하한과의 차이' }).click();
  const at = await columns(page).getAttribute('aria-valuenow');
  await page.keyboard.press('Escape');
  await settled(page);
  await pressTile(page, 'past');
  await opened(page, 'past');
  await expect(columns(page)).toHaveAttribute('aria-valuenow', at ?? '');
  await expect(tile(page, 'past').getByRole('radio', { name: '하한과의 차이' })).toBeChecked();
});

test('지난 공고를 열면 그 공고가 골라지고, 다른 공고를 눌러도 이 공고 표시는 남는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened);
  await expect(figure(page, 'past').getByText('이 공고', { exact: true })).toBeVisible();
  await expect(figure(page, 'past').getByText('이번', { exact: true })).toHaveCount(0);
  await pressTile(page, 'past');
  await opened(page, 'past');
  const mark = tile(page, 'past').getByRole('columnheader', { name: /이 공고/ });
  await expect(mark).toHaveCount(1);
  const first = await tile(page, 'past').getByRole('heading', { level: 3 }).first().innerText();
  await columns(page).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tile(page, 'past').getByRole('heading', { level: 3 }).first()).not.toHaveText(first);
  await expect(mark).toHaveCount(1);
});

test('오래된 공고를 열면 그 앞뒤의 공고가 함께 서고 `최근`이라고 부르지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.longAgo);
  await expect(figure(page, 'past').getByText('이 공고', { exact: true })).toBeVisible();
  const around = async () => {
    const heads = await tile(page, 'past').getByRole('columnheader').allInnerTexts();
    const rounds = heads.slice(1);
    const at = rounds.findIndex((text) => text.includes('이 공고'));
    return { before: at, after: rounds.length - 1 - at };
  };
  await pressTile(page, 'past');
  await opened(page, 'past');
  const beside = await around();
  expect(beside.before).toBeGreaterThan(0);
  expect(beside.after).toBeGreaterThan(0);

  await tile(page, 'past')
    .getByRole('button', { name: /이 무렵 12건/ })
    .click();
  await expect(page.getByRole('radio', { name: '이 무렵 12건' })).toBeChecked();
  await expect(page.getByText('이 공고 무렵 2년 낙찰', { exact: true })).toBeVisible();
});

test('오래된 유찰 공고는 같은 날짜의 다른 공고에 흰 띠를 깔지 않고, 맨 위와 값표의 날짜에도 해를 붙인다', async ({
  page
}) => {
  await openNotice(page, NOTICE.failedLongAgo);
  const caption = await tile(page, 'past').locator('[data-slot="tile-caption"]').innerText();
  const [dated] = /\d{2}년 \d+월 \d+일/.exec(caption)!;
  await expect(header(page)).toContainText(dated);
  await expect(figure(page, 'past').locator('[data-slot="past-tag-date"]')).toHaveText(dated);
  await expect(band(page)).toHaveCount(0);
});

// 한 달에 두 번 낸 공고를 날짜로 부르는 것은 `round-head.test.ts`가 본다. 시험의 오늘(`test-clock.ts`)에는 그런 달이 없다.
test('휴대폰의 지난 낙찰에도 세로 눈금이 서고 열마다 달을 적는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotice(page, NOTICE.upcoming);
  const plot = figure(page, 'past');
  for (const tick of ['88', '89', '90'])
    await expect(plot.getByText(tick, { exact: true })).toBeVisible();
  for (const month of ['11월', '12월'])
    await expect(plot.getByText(month, { exact: true })).toBeVisible();
});

test('오래된 유찰 공고는 접힌 칸과 펼친 칸이 같은 공고를 세우고 `최근`이라고 부르지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.failedLongAgo);
  const caption = await tile(page, 'past').locator('[data-slot="tile-caption"]').innerText();
  const [, month, date] = /(\d+)월 (\d+)일/.exec(caption)!;
  await pressTile(page, 'past');
  await opened(page, 'past');
  // 지난해의 공고라 펼친 칸의 두 제목은 연도까지 적는다.
  const day = new RegExp(`^\\d{2}\\.${month}\\.${date} `);
  await expect(tile(page, 'past').getByRole('heading', { level: 3 }).first()).toHaveText(day);
  await expect(tile(page, 'past').getByRole('heading', { name: / 명단 \d+곳$/ })).toHaveText(day);
  await expect(tile(page, 'past').getByRole('button', { name: /이 무렵 12건/ })).toBeVisible();
});

test('넣지 않은 공고도 지난 낙찰의 이 공고 열과 맨 위 칸이 같은 추천을 적는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.notEntered);
  const offer = /\d{2}\.\d{3}/.exec(await pickedCell(page).innerText())![0];
  await expect(figure(page, 'past').getByText('이 공고', { exact: true })).toBeVisible();
  await expect(figure(page, 'past').getByText(offer, { exact: true })).toBeVisible();
  await expect(band(page)).toHaveCount(1);
});

test('명단이 막 나와 지난 목록에 아직 없는 공고는 이웃한 공고에 흰 띠를 깔지 않는다', async ({
  page
}) => {
  await arriveRoster(page);
  try {
    await openNotice(page, NOTICE.waiting);
    await expect(header(page)).toContainText('명단 공개');
    await expect(figure(page, 'past').locator('[data-slot="past-tag-date"]')).toBeVisible();
    await expect(figure(page, 'past').getByText('이 공고', { exact: true })).toHaveCount(0);
    await expect(band(page)).toHaveCount(0);
  } finally {
    await resetRoster(page);
  }
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('추천이 있는 공고에서도 없는 공고에서도 사업장을 바꿀 때 지난 낙찰 그림의 자리와 높이가 그대로다', async ({
    page
  }) => {
    for (const notice of [NOTICE.upcoming, NOTICE.upcomingOtherFloor]) {
      await openNotice(page, notice);
      const plotBox = async () => {
        const box = (await figure(page, 'past').locator('svg').first().boundingBox())!;
        return { y: Math.round(box.y), height: Math.round(box.height) };
      };
      await settled(page);
      const scroll = () => page.evaluate(() => window.scrollY);
      const top = await scroll();
      const before = await plotBox();
      for (const name of ['들꽃축산', '맑은샘식품', '온누리미트']) {
        await pickStanding(page, name);
        const after = await plotBox();
        expect({ ...after, y: after.y + (await scroll()) - top }, `${notice} ${name}`).toEqual(
          before
        );
      }
    }
  });
});
