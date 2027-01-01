/**
 * @module 책임: 상세의 지난 낙찰과 지역 낙찰률에 이번 공고의 값이 함께 서는지, 범례로 줄을 켜고 끄고 접었다 펴도 보던 조건이 남는지, 지금 연 공고의 표시가 다른 공고를 골라도
 * 남는지 확인한다(#1547). 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { settled } from './support/home/home-page';
import {
  NOTICE,
  opened,
  openNotice,
  pickStanding,
  pressTile,
  sheet,
  standingValue,
  tile,
  toggle
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

const figure = (page: Page, id: 'past' | 'region') =>
  tile(page, id).locator('[data-slot="tile-figure"]');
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
  await expect(sheet(page)).toContainText('명단이 나오면 업체마다 값이 여기에 나와요');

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
