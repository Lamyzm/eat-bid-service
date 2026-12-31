/**
 * @module 책임: 사업장이 열 곳을 넘는 계정이 공고 상세에서 어느 사업장이든 고를 수 있는지 — 개찰 전에는 펼친 사업장 표, 결과가 나온 뒤에는 명단의 내 사업장 줄과 `안 넣음` 목록 — 와,
 * 비킨 칸, 유찰 공고, 휴대폰의 칸 배치를 실제 브라우저에서 확인한다(#1547). 학교, 업체, 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  businessCell,
  leadNumber,
  NOTICE,
  opened,
  openNotice,
  pickedCell,
  pickStanding,
  standingValue,
  tile,
  toggle
} from './support/auction-board/board-page';
import { settled, watchShifts } from './support/home/home-page';
import { hydrated } from './support/hydrated';

test.use({ viewport: { width: 1366, height: 768 } });

const more = (page: Page) =>
  tile(page, 'roster')
    .getByRole('group', { name: '사업장' })
    .getByRole('button', {
      name: /나머지/
    });

async function close(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-slot="board-tile"][data-expanded]')).toHaveCount(0);
  await settled(page);
}

test('사업장이 열네 곳이면 마지막 칸이 나머지를 펴고, 표에서 고른 사업장이 접힌 칸에도 선다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { account: '14' });
  await expect(tile(page, 'roster')).toContainText('사업장 14곳');
  await expect(businessCell(page, '여울목수산')).toHaveCount(0);
  await expect(more(page)).toHaveText(/나머지\s*5곳/);
  await more(page).click();
  await opened(page, 'roster');
  const table = tile(page, 'roster').getByRole('table', {
    name: '사업장마다 eatbid 추천과 넣은 값'
  });
  await expect(table.getByRole('row')).toHaveCount(1 + 14);
  const shifts = await watchShifts(page, { countAfterInput: true });
  await table.getByRole('button', { name: '여울목수산', exact: true }).click();
  await expect(page).toHaveURL(/biz=314/);
  await expect(table.getByRole('button', { pressed: true })).toHaveText('여울목수산');
  await expect(standingValue(page).filter({ visible: true })).toContainText('여울목수산');
  expect(await shifts()).toBe(0);
  await close(page);
  await expect(pickedCell(page)).toContainText('여울목수산');
  await expect(more(page)).toHaveText(/나머지\s*5곳/);
});

test('결과가 나온 공고에서는 펼친 명단의 내 사업장 줄을 누르면 기준 사업장이 바뀐다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened, { account: '14' });
  await more(page).click();
  await opened(page, 'roster');
  const lens = tile(page, 'roster').getByRole('slider', { name: '돋보기 위치' });
  const line = tile(page, 'roster').getByRole('table').getByRole('button', { name: '들꽃축산' });
  await line.click();
  await expect(line).toHaveAttribute('aria-pressed', 'true');
  await expect(line).toBeFocused();
  await expect(lens).toHaveAttribute('aria-valuetext', '89.013%');
  await expect(page).toHaveURL(/biz=302/);
  // 남의 업체를 누르면 돋보기만 간다.
  await tile(page, 'roster').getByRole('table').getByRole('button', { name: '한들식품' }).click();
  await expect(lens).toHaveAttribute('aria-valuetext', '88.619%');
  await expect(page).toHaveURL(/biz=302/);
  await close(page);
  await expect(leadNumber(page)).toMatchAriaSnapshot('- paragraph: 4등');
});

test('결과가 나온 공고에 넣지 않은 사업장은 안 넣음 목록에서 고른다', async ({ page }) => {
  await openNotice(page, NOTICE.opened, { account: '14', open: 'roster' });
  const notBid = tile(page, 'roster').getByRole('button', { name: /^안 넣음/ });
  await hydrated(notBid);
  await notBid.click();
  const list = page.getByRole('dialog', { name: '넣지 않은 사업장' });
  await list.getByRole('button', { name: '여울목수산' }).click();
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL(/biz=314/);
  await close(page);
  await expect(leadNumber(page)).toHaveText('안 넣음');
  await expect(pickedCell(page)).toContainText(/여울목수산\s*안 넣음/);
});

test('다른 칸을 펼쳐도 고른 사업장의 값과 복사, 마감까지 남은 시간이 오른쪽 위에 남는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, `${NOTICE.upcoming}?biz=301`);
  await toggle(page, 'past').click();
  await opened(page, 'past');
  const aside = tile(page, 'roster');
  await expect(aside.getByRole('heading', { name: '해오름푸드 넣은 값' })).toBeVisible();
  const lines = aside.locator('[data-slot="notice-aside"]');
  await expect(lines).toContainText('7,604,135원');
  await expect(lines).toContainText(/마감까지 \d+분/);
  await lines.getByRole('button', { name: '해오름푸드 추천 복사' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('7561233');
  await opened(page, 'past');
});

test('유찰 공고는 재공고 날짜와 넣은 사업장의 값을 보이고, 넣지 않은 사업장에 값을 지어내지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.failed);
  await expect(standingValue(page)).toContainText(/재공고\s*\d{1,2}월 \d{1,2}일/);
  await expect(standingValue(page)).toContainText(/요일 \d{2}:\d{2} 개찰/);
  await expect(pickedCell(page)).toContainText(/온누리미트\s*87\.880\s*넣음/);
  await expect(businessCell(page, '해오름푸드')).toContainText('–');
  await pickStanding(page, '해오름푸드');
  await expect(page).toHaveURL(/biz=301/);
});

test('휴대폰에서 칸 다섯이 모두 보이고, 사업장 칸과 칸 안의 복사를 손가락으로 누를 수 있다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotice(page, NOTICE.upcoming);
  for (const id of ['roster', 'past', 'region', 'rec', 'firms'] as const)
    expect((await tile(page, id).boundingBox())?.height, id).toBeGreaterThan(150);
  const small = await tile(page, 'roster')
    .locator('[data-slot="business-cell"] button')
    .evaluateAll((buttons) =>
      buttons.flatMap((button) => {
        const { width, height } = button.getBoundingClientRect();
        return width < 44 || height < 44 ? [`${button.textContent} ${width}×${height}`] : [];
      })
    );
  expect(small).toEqual([]);
  const shifts = await watchShifts(page, { countAfterInput: true });
  await pickStanding(page, '들꽃축산');
  await pickStanding(page, '맑은샘식품');
  expect(await shifts()).toBe(0);
});
