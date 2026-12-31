/**
 * @module 책임: 넣을 공고(`/work`, #1249)의 칸 여닫기(누름·자판·Esc·뒤로 가기, 다른 칸이 밀리지 않음), 고른 공고의 카드와 표의 값이 같은지, 방식 성적, 휴대폰의
 * 아래 판, 창 크기 열한 가지의 맞춤을 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { looksDuring } from './support/home/home-motion';
import { settled, tileBoxes } from './support/home/home-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';
import {
  card,
  chip,
  openWork,
  RECENT,
  recount,
  rows,
  signInWork,
  tile,
  tileToggle,
  WORK_TILES,
  workReady
} from './support/work/work-page';
import { fetchRoute } from './support/fetch-route';

test.use({ viewport: { width: 1366, height: 633 } });

const SMALL_TILES = WORK_TILES.filter((id) => id !== 'list');
const expanded = '[data-expanded]';

type ValueRow = {
  readonly auctionId: string;
  national: { state: string };
  readonly businesses: { cell: { state: string } }[];
  summary: { kind: string; reason?: string };
};

/**
 * 앞 공고 `count`건의 값을 지우고, 남은 것 가운데 값이 있는 첫 공고의 번호를 돌려준다. 앞 공고가 하한율 88%처럼 원래 값이 없을 수도 있어 줄 번호를 못 박지 않고
 * 응답에서 찾는다(#1411).
 */
async function blankLeadingValues(
  page: Page,
  { count, state, until }: { count: number; state: string; until?: Promise<void> }
): Promise<{ readonly firstValued: Promise<string> }> {
  const firstValued = Promise.withResolvers<string>();
  await page.route('**/api/v1/me/notice-values*', async (route) => {
    const response = await fetchRoute(route);
    const body = (await response.json()) as { rows: ValueRow[] };
    for (const row of body.rows.slice(0, count)) {
      row.national = { state };
      for (const business of row.businesses) business.cell = { state };
      row.summary = { kind: 'none', reason: state };
    }
    const first = body.rows.find(({ summary }) => summary.kind !== 'none');
    if (first !== undefined) firstValued.resolve(first.auctionId);
    await until;
    await route.fulfill({ response, json: body });
  });
  return { firstValued: firstValued.promise };
}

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
  // 지역 거름을 끄면 `참가제한지역 모름` 칩만 없어진다. 답이 늦게 와서 건수의 자릿수와 막대가 바뀌어도 칩, 단추, 날짜는 제자리에 있다.
  const places = () =>
    page
      .locator('#main-content')
      .locator('[data-chip], [data-slot="notices-every"], [data-slot="due-strip"] > li')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { left, top, width } = node.getBoundingClientRect();
          return [
            node.getAttribute('data-chip') ?? node.lastElementChild?.textContent,
            left,
            top,
            width
          ];
        })
      );
  const stood = await places();
  for (const key of ['rebid', 'recent', 'fresh']) {
    await chip(page, key).click();
    await workReady(page);
    expect(await tileBoxes(page), key).toEqual(before);
    const now = await places();
    expect(now, key).toEqual(
      stood.filter(([name]) => name !== 'area-unknown' || now.some(([other]) => other === name))
    );
  }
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
  test(`거름을 모두 풀어도 찾기 칸과 표가 올라오지 않는다: 폭 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openWork(page);
    const places = () =>
      page
        .locator('#main-content')
        .locator(
          '[data-slot="notices-search"], [data-slot="notices-conditions"], [data-slot="notices-scroll"]'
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

test('처음 연 카드는 값이 있는 첫 공고이고, 앞선 하한율 88% 공고의 차례는 그대로다', async ({
  page
}) => {
  // 첫 공고가 값을 내지 않는 공고인 날을 만든다.
  const { firstValued } = await blankLeadingValues(page, {
    count: 1,
    state: 'floor-rate-excluded'
  });
  await openWork(page);
  await expect(rows(page).first().locator('[data-column="value"]')).toHaveText('–');
  await expect(rows(page).first().locator('[aria-current="true"]')).toHaveCount(0);
  await expect(rows(page).locator('[aria-current="true"]')).toHaveCount(1);
  await expect(rows(page).locator(`[data-notice="${await firstValued}"]`)).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect(card(page).locator('[data-slot="card-values"]')).toBeVisible();
  // 값 없는 공고도 눌러 그대로 볼 수 있다.
  await rows(page).first().locator('[data-notice]').click();
  await expect(card(page)).toContainText('하한율 88% 공고에는 아직');
});

test('값이 늦게 와도 카드는 한 번 선 공고에서 바뀌지 않는다', async ({ page }) => {
  const held = Promise.withResolvers<void>();
  const { firstValued } = await blankLeadingValues(page, {
    count: 3,
    state: 'not-computed',
    until: held.promise
  });
  await signInWork(page, '10');
  await page.goto('/work');
  await expect(rows(page).nth(5)).toBeVisible();
  const title = card(page).getByRole('heading', { level: 3 });
  await expect(title).toHaveCount(0);
  held.resolve();
  await workReady(page);
  const first = rows(page).locator(`[data-notice="${await firstValued}"]`);
  await expect(first).toHaveAttribute('aria-current', 'true');
  await expect(title).toHaveText(await first.innerText());
});

test('줄을 고르면 카드가 그 공고로 바뀌고 표와 카드의 값이 같다', async ({ page }) => {
  await openWork(page);
  const seen = { value: 0, range: 0, dash: 0, notYet: 0 };
  for (let index = 0; index < 24; index += 1) {
    const row = rows(page).nth(index);
    await row.locator('[data-notice]').click();
    const school = await row.locator('[data-notice]').innerText();
    await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(school);
    const shown = (await row.locator('[data-column="value"]').innerText()).trim();
    const percents = await card(page).locator('[data-slot="card-values"] b').allInnerTexts();
    if (shown === '–') {
      seen.dash += 1;
      await expect(card(page)).toContainText(
        '하한율 88% 공고에는 아직 eatbid 값을 제공하지 않아요'
      );
      expect(percents).toEqual([]);
    } else if (shown === '값 없음') {
      await expect(card(page)).toContainText('이 공고에는 eatbid 값이 없어요');
      expect(percents).toEqual([]);
    } else if (shown === '계산 전') {
      seen.notYet += 1;
      await expect(card(page)).toContainText('eatbid 값을 아직 계산하지 않았어요');
    } else if (shown.includes('~')) {
      seen.range += 1;
      const [low, high] = shown.split('\n')[0]!.split('~');
      expect([percents[0], percents.at(-1)]).toEqual([`${low}%`, high]);
    } else {
      seen.value += 1;
      expect(percents).toEqual([shown.split('\n')[0]]);
      await expect(card(page).locator('[data-slot="card-values"]')).toContainText(
        /[\d,]+원/.exec(shown)![0]
      );
    }
  }
  expect(seen.range, '사업장마다 다른 값').toBeGreaterThan(0);
  expect(seen.dash, '하한율 88%').toBeGreaterThan(0);
});

test('사업장이 한 곳이면 표와 카드의 % 와 금액이 같고 사업장 고르기가 없다', async ({ page }) => {
  await openWork(page, { account: '1' });
  await expect(page.getByRole('button', { name: /사업장 고르기/ })).toHaveCount(0);
  const at = recount(RECENT).findIndex(
    ({ wire }) => wire.floorRate?.value === '90.000' && Number(wire.auctionAttemptId) % 23 !== 0
  );
  const row = rows(page).nth(at);
  await row.locator('[data-notice]').click();
  const [percent, amount] = (await row.locator('[data-column="value"]').innerText()).split('\n');
  await expect(card(page).locator('[data-slot="card-values"]')).toContainText(percent!);
  await expect(card(page).locator('[data-slot="card-values"]')).toContainText(
    amount!.replace('전국 값', '').trim()
  );
});

test('방향키로 줄을 옮기면 카드가 따라오고 Enter를 누르면 카드 제목으로 간다', async ({ page }) => {
  await openWork(page);
  await rows(page).first().locator('[data-notice]').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const third = rows(page).nth(2).locator('[data-notice]');
  await expect(third).toBeFocused();
  await expect(third).toHaveAttribute('aria-current', 'true');
  const title = card(page).getByRole('heading', { level: 3 });
  await expect(title).toHaveText(await third.innerText());
  await page.keyboard.press('Enter');
  await expect(title).toBeFocused();
});

test('eaT에서 열기는 새 창으로 eaT 첫 화면을 여는 링크다', async ({ page }) => {
  await openWork(page);
  const link = card(page).getByRole('link', { name: /^eaT에서 열기/ });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toBeInViewport({ ratio: 1 });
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

test('휴대폰에서는 줄을 누르면 카드가 아래에서 올라오고 닫으면 누른 줄로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openWork(page);
  const opener = rows(page).nth(1).locator('[data-notice]');
  await opener.click();
  const sheet = page.getByRole('dialog', { name: await opener.innerText() });
  await expect(sheet.getByRole('link', { name: /^eaT에서 열기/ })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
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
