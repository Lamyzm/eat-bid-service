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

/** 칸마다 이름, 값, 금액이 칸 안에 들고 서로 겹치지 않는지 본다. 어긋난 것을 이름과 함께 돌려준다. */
const spilled = (page: Page) =>
  tile(page, 'roster')
    .locator('[data-slot="business-cell"]')
    .evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const frame = cell.getBoundingClientRect();
        const boxes = [...cell.querySelectorAll('[data-slot^="cell-"]')]
          .map((part) => ({
            slot: part.getAttribute('data-slot'),
            at: part.getBoundingClientRect()
          }))
          .filter(({ at }) => at.width > 1 && at.height > 1);
        return boxes
          .filter(({ at }) => at.right > frame.right + 1 || at.bottom > frame.bottom + 1)
          .map(({ slot }) => `${cell.textContent} ${slot}`);
      })
    );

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
  // 글자가 바뀐 칸은 소수점 아래에서 움직일 수 있다. 눈에 보이는 밀림은 이보다 백 배 넘게 크다.
  expect(await shifts()).toBeLessThan(0.001);
  await close(page);
  await expect(pickedCell(page)).toContainText('여울목수산');
  await expect(more(page)).toHaveText(/나머지\s*5곳/);
});

test('사업장이 세 곳에서 다섯 곳이면 칸이 한 줄에 서고 이름과 값, 금액이 칸을 넘지 않는다', async ({
  page
}) => {
  for (const account of ['3', '5'])
    for (const notice of [NOTICE.upcoming, NOTICE.opened]) {
      await openNotice(page, notice, { account });
      for (const size of [
        { width: 1366, height: 768 },
        { width: 1024, height: 768 },
        { width: 2560, height: 1440 }
      ]) {
        const where = `${account}곳 ${notice} ${size.width}`;
        await page.setViewportSize(size);
        await settled(page);
        const cells = tile(page, 'roster').locator('[data-slot="business-cell"]');
        await expect(cells, where).toHaveCount(Number(account));
        const tops = await cells.evaluateAll((all) =>
          all.map((cell) => Math.round(cell.getBoundingClientRect().top))
        );
        expect(new Set(tops).size, where).toBe(1);
        expect(await spilled(page), where).toEqual([]);
      }
    }
});

test('나머지 칸을 자판으로 펴면 초점이 닫기 단추로 가고, 닫으면 여는 단추로 돌아온다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { account: '14' });
  await more(page).focus();
  await page.keyboard.press('Enter');
  await opened(page, 'roster');
  await expect(toggle(page, 'roster')).toBeFocused();
  await close(page);
  await expect(toggle(page, 'roster')).toBeFocused();
});

test('결과가 나온 공고에서 어느 사업장을 골라도 등수와 그림, 사업장 칸의 자리가 그대로다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened);
  const places = async () => {
    await page.mouse.move(0, 0);
    await settled(page);
    return tile(page, 'roster').evaluate((area) =>
      ['notice-number', 'notice-roster', 'cells-head', 'business-cells'].map((slot) => {
        const { x, y, width } = area
          .querySelector(`[data-slot="${slot}"]`)!
          .getBoundingClientRect();
        return `${slot} ${Math.round(x)},${Math.round(y)} ${Math.round(width)}`;
      })
    );
  };
  const before = await places();
  const shifts = await watchShifts(page, { countAfterInput: true });
  for (const name of ['들꽃축산', '맑은샘식품', '온누리미트', '해오름푸드']) {
    await pickStanding(page, name);
    expect(await places(), name).toEqual(before);
  }
  expect(await shifts()).toBe(0);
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
  await expect(lens).toHaveAttribute('aria-valuetext', '89.012%');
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
  await expect(pickedCell(page)).toContainText(/여울목수산\s*추천\s*88\.720\s*안 넣음/);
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

test('오른쪽 위로 비킨 칸은 줄 수가 다른 사업장으로 바꿔도 제목과 숫자가 제자리다', async ({
  page
}) => {
  const tops = async (notice: string, business: string) => {
    await openNotice(page, `${notice}?open=past&biz=${business}`, { account: '3-mixed' });
    await opened(page, 'past');
    return tile(page, 'roster').evaluate((aside) =>
      ['tile-title', 'tile-number'].map((slot) =>
        Math.round(aside.querySelector(`[data-slot="${slot}"]`)!.getBoundingClientRect().top)
      )
    );
  };
  for (const notice of [NOTICE.opened, NOTICE.upcoming, NOTICE.upcomingOtherFloor]) {
    const first = await tops(notice, '301');
    for (const business of ['302', '303'])
      expect(await tops(notice, business), `${notice} ${business}`).toEqual(first);
  }
});

test('유찰 공고는 재공고 날짜와 넣은 사업장의 값을 보이고, 넣지 않은 사업장에는 마감 전에 받은 추천을 보인다', async ({
  page
}) => {
  await openNotice(page, NOTICE.failed);
  await expect(standingValue(page)).toContainText(/재공고\s*\d{1,2}월 \d{1,2}일/);
  await expect(standingValue(page)).toContainText(/요일 \d{2}:\d{2} 개찰/);
  await expect(pickedCell(page)).toContainText(/온누리미트\s*88\.334\s*추천\s*87\.880\s*넣음/);
  await expect(businessCell(page, '해오름푸드')).toContainText(/88\.802\s*추천/);
  await pickStanding(page, '해오름푸드');
  await expect(page).toHaveURL(/biz=301/);
});

test('유찰 공고에서 마감 전에 추천을 본 적이 없는 사업장에는 값을 지어내지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.failed, { account: '10-usual-unseen' });
  await expect(pickedCell(page)).toContainText(/온누리미트.*87\.880\s*넣음/);
  await expect(businessCell(page, '해오름푸드')).toContainText('–');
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
