/**
 * @module 책임: 넣을 공고(`/work`, #1249)의 칸 여닫기(누름·자판·Esc·뒤로 가기, 다른 칸이 밀리지 않음), 방식 성적, 창 크기 열한 가지의
 * 맞춤을 실제 브라우저에서 확인한다. 공고 목록과 고른 공고는 `work-notices.spec.ts`가 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { looksDuring } from './support/home/home-motion';
import { settled, tileBoxes } from './support/home/home-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';
import {
  chip,
  openConditions,
  openWork,
  option,
  rows,
  tile,
  tileToggle,
  WORK_TILES,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });

const SMALL_TILES = WORK_TILES.filter((id) => id !== 'list');
const expanded = '[data-expanded]';

test('작은 칸을 누르면 그 칸이 펼쳐지고, 다시 누르거나 Esc를 누르면 목록이 같은 자리로 돌아온다', async ({
  page
}) => {
  await openWork(page);
  const before = await tileBoxes(page);
  for (const id of SMALL_TILES) {
    const opener = tileToggle(page, id);
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(tile(page, id)).toHaveAttribute('data-expanded');
    await expect(page).toHaveURL(new RegExp(`open=${id}`));
    await workReady(page);
    await page.keyboard.press('Escape');
    await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
    await settled(page);
    expect(await tileBoxes(page), id).toEqual(before);
    await expect(opener, `${id} 초점`).toBeFocused();
  }
});

test('뒤로 가기는 펼친 칸을 닫아 목록으로 돌아오고, 앞으로 가기는 그 칸을 다시 편다', async ({
  page
}) => {
  await openWork(page);
  await tileToggle(page, 'item').click();
  await workReady(page);
  await expect(tile(page, 'item')).toHaveAttribute('data-expanded');
  await page.goBack();
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await expect(page).toHaveURL(/\/work$/);
  await page.goForward();
  await expect(tile(page, 'item')).toHaveAttribute('data-expanded');
});

test('화면에 들어와 첫 Tab을 누르면 본문으로 건너뛰기에 선다', async ({ page }) => {
  await openWork(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: '본문으로 건너뛰기' });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('padding', '8px 12px');
});

test('주소의 칸 이름이 없는 이름이면 목록이 펼쳐진다', async ({ page }) => {
  await openWork(page, { search: '?open=nothing' });
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await expect(rows(page).first()).toBeVisible();
});

test('거름을 바꾸고 새 자료가 들어와도 다른 칸이 밀리지 않는다', async ({ page }) => {
  await openWork(page);
  const before = await tileBoxes(page);
  // 답이 늦게 와서 건수의 자릿수와 막대가 바뀌어도 목록의 머리, 전체 보기, 날짜, 목록의 시작은 제자리에 있다.
  const places = () =>
    page
      .locator('#main-content')
      .locator(
        '[data-slot="notices-head"] > h3, [data-slot="notices-every"], [data-slot="notices-scroll"], [data-slot="due-strip"] > li'
      )
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { left, top, width } = node.getBoundingClientRect();
          return [left, top, width];
        })
      );
  const stood = await places();
  await openConditions(page);
  // `모름`을 먼저 누른다. 재공고와 오늘 올라온 공고로 좁힌 뒤에는 모름이 0건인 날이 있어 단추가 잠긴다.
  for (const key of ['area-unknown', 'rebid', 'fresh']) {
    await option(page, key).click();
    await workReady(page);
    expect(await tileBoxes(page), key).toEqual(before);
    expect(await places(), key).toEqual(stood);
  }
  // 칩 자리도 미리 비워 둔 높이라 거름이 하나도 없어도 목록이 올라오지 않는다.
  await page.keyboard.press('Escape');
  await chip(page, 'recent').click();
  await workReady(page);
  expect(await places()).toEqual(stood);
});

test('건수가 가장 큰 수보다 넓게 그려져도 칩과 목록 제목의 폭은 그대로다', async ({ page }) => {
  await openWork(page);
  // CI의 리눅스는 `10`을 `52`보다 1px 넓게 그린다(#1420). 환경과 시각에 기대지 않으려고 적힌 수의 글자 사이를 벌려 넓힌다.
  const held = page.locator('#main-content [data-slot="held-count"]');
  await expect(held.first()).toBeVisible();
  const widths = () =>
    held.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
  const before = await widths();
  await held.locator('span').evaluateAll((nodes) => {
    for (const node of nodes) node.style.letterSpacing = '2em';
  });
  // 벌린 수가 모두 제 자리보다 넓어졌는지 먼저 본다. 넓어지지 않았으면 아래 단언이 아무것도 말하지 않는다.
  const wider = await held
    .locator('span')
    .evaluateAll((nodes) =>
      nodes.map(
        (node) =>
          node.getBoundingClientRect().width >
          (node.parentElement?.getBoundingClientRect().width ?? Infinity)
      )
    );
  expect(wider).toEqual(before.map(() => true));
  expect(await widths()).toEqual(before);
});

test('품목 칸에서 직접 고르면 그 품목의 공고만 나오고 막대의 수와 목록 수가 같다', async ({
  page
}) => {
  await openWork(page, { search: '?open=item' });
  const picks = tile(page, 'item').getByRole('group', { name: '품목 고르기' });
  for (const name of ['수산물', '육류', '가금류']) {
    await picks.getByRole('button', { name: new RegExp(`^${name} `) }).click();
    await workReady(page);
  }
  await expect(picks.getByRole('button', { pressed: true })).toHaveCount(1);
  const count = await picks.getByRole('button', { pressed: true }).locator('b').innerText();
  await expect(tile(page, 'item').getByRole('heading', { level: 3 }).last()).toHaveText(
    `수산물 ${count}건`
  );
});

for (const width of [390, 768]) {
  test(`거름을 모두 풀어도 목록이 올라오지 않는다: 폭 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openWork(page);
    const places = () =>
      page
        .locator('#main-content')
        .locator(
          '[data-slot="notices-head"], [data-slot="notices-conditions"], [data-slot="notices-scroll"]'
        )
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
    const before = await places();
    expect(before).toHaveLength(3);
    await page.locator('#main-content [data-slot="notices-every"]').click();
    await workReady(page);
    expect(await places()).toEqual(before);
  });
}

test('작은 칸 넷의 숫자는 제목 아래 같은 자리에 서고, 방식의 막대가 빠지지 않는다', async ({
  page
}) => {
  await openWork(page);
  const places = await page.evaluate(() =>
    ['due', 'area', 'item', 'value'].map((id) => {
      const tile = document.querySelector(`#main-content [data-tile='${id}']`);
      const number = tile?.querySelector(`[data-slot='tile-number']`)?.getBoundingClientRect();
      const box = tile?.getBoundingClientRect();
      if (number === undefined || box === undefined) return null;
      return `${Math.round(number.left - box.left)},${Math.round(number.top - box.top)}`;
    })
  );
  expect(places).not.toContain(null);
  expect(new Set(places).size).toBe(1);
  const lines = tile(page, 'value').locator('[data-slot="method-line"]');
  await expect(lines).toHaveCount(3);
  await expect(lines.last()).toBeInViewport({ ratio: 1 });
  const last = await lines.last().evaluate((line) => {
    const list = line.parentElement?.getBoundingClientRect();
    const box = line.getBoundingClientRect();
    return list !== undefined && box.bottom <= list.bottom + 1 && box.left < list.right;
  });
  expect(last).toBe(true);
});

test('작은 칸을 처음 열 때 옆 칸에 보이던 그림은 깜빡이지 않는다', async ({ page }) => {
  await openWork(page);
  const beside = `#main-content [data-tile]:not([data-tile="due"], [data-tile="list"])`;
  const seen = await looksDuring(
    page,
    { '옆 칸의 그림': { selector: `${beside} [data-slot="tile-figure"]`, read: 'opacity' } },
    () => tileToggle(page, 'due').click()
  );
  await expect(tile(page, 'due')).toHaveAttribute('data-expanded');
  expect(seen).toEqual({ '옆 칸의 그림': 1 });
});

test('작은 칸에 마우스를 올리면 제목, 숫자, 그림이 함께 떠오르고 서로의 자리는 그대로다', async ({
  page
}) => {
  await openWork(page);
  for (const id of SMALL_TILES) {
    const small = tile(page, id);
    /** 칸 안에서 보이는 것들의 자리다. 제목에서 잰 거리라 함께 떠오른 만큼은 빠진다. */
    const places = () =>
      small.evaluate((node) => {
        const boxes = [
          ...node.querySelectorAll('[data-slot="tile-title"], [data-slot="tile-face"] *')
        ]
          .map((it) => it.getBoundingClientRect())
          // 그리지 않은 요소는 칸이 어디에 있든 화면 왼쪽 위의 0×0이라 자리가 없다.
          .filter(({ width, height }) => width > 0 || height > 0);
        const { left, top } = boxes[0]!;
        return boxes.map(({ x, y, width, height }) =>
          [x - left, y - top, width, height].map((length) => Math.round(length * 10) / 10)
        );
      });
    await page.mouse.move(2, 2);
    const before = await places();
    await small.hover();
    await expect(small.locator('[data-slot="tile-body"]'), id).toHaveCSS('translate', '0px -2px');
    expect(await places(), id).toEqual(before);
  }
});

test('eatbid 추천을 펼치면 방식 넷의 지난 1년 성적이 서고 고르는 단추는 없다', async ({ page }) => {
  await openWork(page, { search: '?open=value' });
  const value = tile(page, 'value');
  // 머리 줄, 방식 넷, 실제 결과다.
  await expect(
    value.getByRole('table', { name: '방식별 최근 1년 낙찰' }).getByRole('row')
  ).toHaveCount(6);
  await expect(value.getByRole('table', { name: '달마다 낙찰 건수' }).getByRole('row')).toHaveCount(
    13
  );
  await expect(value.locator(expanded).getByRole('radio')).toHaveCount(0);
});

const FITS = [
  ...['10', '1', '10-nopass'].flatMap((account) => WORK_TILES.map((id) => ({ account, id }))),
  { account: '3-zero', id: 'list' },
  { account: '10-late', id: 'list' }
] as const;

for (const { account, id } of FITS) {
  test(`${account} 계정의 ${id} 칸을 펼친 모습은 창 크기 열한 가지에서 넘침·겹침·잘림·작은 글자가 없다`, async ({
    page
  }) => {
    await openWork(page, { account, search: id === 'list' ? '' : `?open=${id}` });
    for (const size of WINDOW_SIZES) {
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${size.width}×${size.height}`);
    }
  });
}
