/**
 * @module 책임: 넣을 공고(`/work`, #1249)의 첫 목록과 거름 — 최근 넣은 지역과 품목, 칩, 날짜·시각 막대, 지역·품목 단추, 이름 찾기 — 을 실제 브라우저에서 누르며, 단추에
 * 적힌 수가 눌렀을 때의 목록 수와 원천 공고에서 다시 센 수와 모두 같은지 본다. 칸 여닫기와 상태는 `work-tiles.spec.ts`, `work-states.spec.ts`가 본다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { workArea } from './support/work/areas';
import type { NoticeNarrowing } from './support/work/filter';
import {
  chip,
  clear,
  expectTotal,
  grouped,
  items,
  nameSearch,
  openWork,
  RECENT,
  RECENT_AREAS,
  RECENT_KINDS,
  recount,
  rows,
  tile,
  total,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });

/** 단추의 이름 끝에 적힌 건수다. */
async function countOf(button: Locator): Promise<number> {
  const name = (await button.getAttribute('aria-label')) ?? (await button.innerText());
  return Number(/([\d,]+)건?$/.exec(name.trim())![1]!.replaceAll(',', ''));
}

const idOf = (label: string) => workArea(label).codeValueId;
const sidoButton = (page: Page, name: string) =>
  tile(page, 'area').getByRole('button', { name: new RegExp(`^${name} [\\d,]+건`) });

test('처음 목록은 최근 넣은 지역과 품목의 공고이고, 머리에는 거르기 전 전체 수가 선다', async ({
  page
}) => {
  await openWork(page);
  await expectTotal(page, RECENT);
  await expect(chip(page, 'recent')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'recent')).toHaveText(
    `최근 넣은 지역 김해시 외 5곳 ${grouped(recount(RECENT).length)}`
  );
  await expect(page.locator('#main-content')).toContainText(`마감 전 ${items(recount({}).length)}`);
  await expect(chip(page, 'items')).toHaveText('육류 외 1개');
  await expect(chip(page, 'item-unknown')).toHaveAttribute('aria-pressed', 'true');
  const first = recount(RECENT)[0]!;
  await expect(rows(page).first()).toContainText(first.wire.organization!.label!);
  await expect(clear(page)).toHaveCount(0);
});

test('칩에 적힌 수는 눌렀을 때의 목록 수와 같고, 다시 누르면 풀린다', async ({ page }) => {
  await openWork(page);
  const today = recount({}).find(({ announcedOn }) => announcedOn > '2000')!;
  const announcedOn = recount({}).reduce(
    (latest, notice) => (notice.announcedOn > latest ? notice.announcedOn : latest),
    today.announcedOn
  );
  for (const [key, query] of [
    ['fresh', { announcedOn }],
    ['rebid', { changeKind: 'rebid' }],
    ['floor-90', { floorRate: '90' }],
    ['floor-88', { floorRate: '88' }]
  ] as const) {
    const count = await countOf(chip(page, key));
    expect(count, key).toBeGreaterThan(0);
    await chip(page, key).click();
    await expect(chip(page, key)).toHaveAttribute('aria-pressed', 'true');
    await expectTotal(page, { ...RECENT, ...query });
    await expect(total(page), key).toHaveText(`마감 순 ${items(count)}`);
    await chip(page, key).click();
    await expect(chip(page, key)).toHaveAttribute('aria-pressed', 'false');
  }
  await expectTotal(page, RECENT);
});

test('전체 보기를 누르면 거름이 모두 풀려 적힌 수만큼 나오고, 초기화로 처음 목록에 돌아온다', async ({
  page
}) => {
  await openWork(page);
  await chip(page, 'floor-90').click();
  await nameSearch(page).fill('윤슬');
  await expect(page).toHaveURL(/q=/);
  await workReady(page);
  const every = page.getByRole('button', { name: /^전체 .*보기$/ });
  await expect(every).toHaveText(`전체 ${items(recount({}).length)} 보기`);
  await every.click();
  await expectTotal(page, {});
  await expect(nameSearch(page)).toHaveValue('');
  await expect(every).toHaveCount(0);
  const recent = await countOf(chip(page, 'recent'));
  expect(recent, '전국에서 적힌 최근 지역 수').toBe(recount(RECENT_AREAS).length);
  await clear(page).click();
  await expectTotal(page, RECENT);
});

test('고른 지역을 하나씩 빼 하나도 남지 않으면 전국이 아니라 최근 넣은 지역으로 돌아온다', async ({
  page
}) => {
  await openWork(page, { search: '?area=all' });
  await nameSearch(page).fill('서울');
  await page.getByRole('button', { name: '서울 전체 공고 보기' }).click();
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: [idOf('서울/전체')],
    eligibilityUnknown: 'exclude'
  });
  await chip(page, 'areas').click();
  await expectTotal(page, RECENT);
  await expect(chip(page, 'recent')).toHaveAttribute('aria-pressed', 'true');
});

test('참가제한지역 모름을 누르면 적힌 수만큼 목록이 는다', async ({ page }) => {
  await openWork(page);
  const count = await countOf(chip(page, 'area-unknown'));
  expect(count).toBeGreaterThan(0);
  await chip(page, 'area-unknown').click();
  await expect(chip(page, 'area-unknown')).toHaveAttribute('aria-pressed', 'true');
  await expectTotal(page, { ...RECENT_KINDS, eligibilityArea: RECENT.eligibilityArea });
  await expect(total(page)).toHaveText(`마감 순 ${items(recount(RECENT).length + count)}`);
});

test('마감일 막대를 누르면 그날만, 시각 막대를 누르면 그 시각만 남고 수가 서로 맞는다', async ({
  page
}) => {
  await openWork(page, { search: '?open=due' });
  const days = tile(page, 'due').getByRole('group', { name: '마감일 고르기' });
  const day = days.getByRole('button', { disabled: false }).nth(1);
  const onDay = await countOf(day);
  await day.click();
  await expect(day).toHaveAttribute('aria-pressed', 'true');
  await workReady(page);
  await expect(tile(page, 'due').getByRole('button', { name: /^공고 .*보기$/ })).toHaveText(
    `공고 ${items(onDay)} 보기`
  );
  const hours = tile(page, 'due').getByRole('group', { name: /마감 시각 고르기$/ });
  await expect(hours.getByRole('button')).toHaveCount(24);
  const each = await Promise.all((await hours.getByRole('button').all()).map(countOf));
  expect(each.reduce((sum, count) => sum + count, 0)).toBe(onDay);

  const hour = hours.getByRole('button', { disabled: false }).first();
  const inHour = await countOf(hour);
  await hour.click();
  await workReady(page);
  const url = new URL(page.url());
  await tile(page, 'due')
    .getByRole('button', { name: /^공고 .*보기$/ })
    .click();
  await expectTotal(page, {
    ...RECENT,
    closesOn: url.searchParams.get('day')!,
    closesHour: Number(url.searchParams.get('hour'))
  });
  await expect(total(page)).toHaveText(`마감 순 ${items(inHour)}`);
  await chip(page, 'day').click();
  await expectTotal(page, RECENT);
});

test('김해시를 고르면 경남 전체 제한 공고가 함께 나오고, 함께 켜진 것은 보이며 뺄 수 있다', async ({
  page
}) => {
  await openWork(page, { search: `?area=all&open=area` });
  // 이름표가 도형을 덮고 누름을 대신 받는다. 사람이 누르는 그 자리를 그대로 누른다.
  await sidoButton(page, '경남').click({ force: true });
  const sigungus = tile(page, 'area').getByRole('group', { name: '시군구 고르기' });
  const gimhae = sigungus.getByRole('button', { name: /^김해시 / });
  const promised = await gimhae.locator('b').innerText();
  await gimhae.click();
  await workReady(page);
  await page.keyboard.press('Escape');
  await expect(total(page)).toHaveText(`마감 순 ${promised}건`);
  const both = [idOf('경남/김해시'), idOf('경남/전체')];
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: both,
    eligibilityUnknown: 'exclude'
  });
  await expect(chip(page, 'areas')).toHaveText('경남 김해시');
  await expect(chip(page, 'sidos')).toHaveText('경남 전체');

  await chip(page, 'sidos').click();
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: [both[0]!],
    eligibilityUnknown: 'exclude'
  });
  await expect(chip(page, 'sidos')).toHaveCount(0);
  // 주소에만 남는다. 같은 주소를 다시 열어도 뺀 것이 그대로다.
  await page.reload();
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: [both[0]!],
    eligibilityUnknown: 'exclude'
  });
  await clear(page).click();
  await expectTotal(page, RECENT);
});

test('품목은 여럿을 함께 고르고, 품목 미표시는 수를 보인 채 눌러 더한다', async ({ page }) => {
  await openWork(page, { search: '?open=item&item=all' });
  const group = tile(page, 'item').getByRole('group', { name: '품목 고르기' });
  const meat = group.getByRole('button', { name: /^육류 / });
  const alone = await countOf(meat);
  expect(alone).toBe(recount({ ...RECENT_AREAS, items: ['육류'] }).length);
  await meat.click();
  await group.getByRole('button', { name: /^수산물 / }).click();
  await workReady(page);
  const picked = { ...RECENT_AREAS, items: ['수산물', '육류'] as const };
  const query = { ...picked, items: [...picked.items] };
  await page.keyboard.press('Escape');
  await expectTotal(page, query);
  const unknown = await countOf(chip(page, 'item-unknown'));
  expect(unknown).toBe(recount(RECENT_AREAS).filter(({ items: all }) => all.length === 0).length);
  await chip(page, 'item-unknown').click();
  await expectTotal(page, { ...query, itemUnknown: 'include' });
  await expect(total(page)).toHaveText(`마감 순 ${items(recount(query).length + unknown)}`);
});

test('처음 켜진 품목 조건을 빼면 모든 품목이 나오고, 품목 미표시만 끄면 적힌 수만큼 준다', async ({
  page
}) => {
  await openWork(page);
  const unknown = await countOf(chip(page, 'item-unknown'));
  await chip(page, 'item-unknown').click();
  await expect(chip(page, 'item-unknown')).toHaveAttribute('aria-pressed', 'false');
  await expectTotal(page, { ...RECENT_AREAS, items: RECENT_KINDS.items });
  await expect(total(page)).toHaveText(`마감 순 ${items(recount(RECENT).length - unknown)}`);
  await chip(page, 'items').click();
  await expectTotal(page, RECENT_AREAS);
  await expect(chip(page, 'items')).toHaveCount(0);
  await page.reload();
  await expectTotal(page, RECENT_AREAS);
  await clear(page).click();
  await expectTotal(page, RECENT);
});

test('처음 거름에 품목을 더하면 직접 고른 것이 되어 품목 미표시가 빠지고, 눌러 다시 함께 본다', async ({
  page
}) => {
  await openWork(page, { search: '?open=item' });
  const group = tile(page, 'item').getByRole('group', { name: '품목 고르기' });
  await group.getByRole('button', { name: /^수산물 / }).click();
  await workReady(page);
  await page.keyboard.press('Escape');
  const picked: NoticeNarrowing = { ...RECENT_AREAS, items: ['육류', '가금류', '수산물'] };
  await expectTotal(page, picked);
  await chip(page, 'item-unknown').click();
  await expectTotal(page, { ...picked, itemUnknown: 'include' });
});

test('학교 이름으로 찾고, 지역 이름을 적으면 그 지역으로 거르는 줄이 표를 밀지 않고 뜬다', async ({
  page
}) => {
  await openWork(page);
  await nameSearch(page).fill('윤슬');
  await expect(page).toHaveURL(/q=/);
  await expectTotal(page, { ...RECENT, q: '윤슬' });

  await nameSearch(page).fill('부산');
  const pick = page.getByRole('button', { name: '부산 전체 공고 보기' });
  await expect(pick).toBeVisible();
  await workReady(page);
  const before = await tile(page, 'list').locator('[data-slot="notices-scroll"]').boundingBox();
  await pick.click();
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: [idOf('부산/전체')],
    eligibilityUnknown: 'exclude'
  });
  await expect(nameSearch(page)).toHaveValue('');
  expect(await tile(page, 'list').locator('[data-slot="notices-scroll"]').boundingBox()).toEqual(
    before
  );
});

test('품목이 적히지 않은 공고는 숨기지 않고 공고 제목을 보인다', async ({ page }) => {
  await openWork(page);
  const index = recount(RECENT).findIndex(({ items: all }) => all.length === 0);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(index).toBeLessThan(100);
  await expect(rows(page).nth(index)).toContainText(recount(RECENT)[index]!.wire.title!);
});

test('끝까지 내리면 다음 100건을 이어 읽고, 값은 그 100건씩만 묻는다', async ({ page }) => {
  const asked: number[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/notice-values')) asked.push(url.searchParams.getAll('ids').length);
  });
  await openWork(page, { search: '?item=all' });
  await expect(rows(page)).toHaveCount(100);
  // 한 번 내릴 때마다 한 쪽을 읽는다. 사람처럼 끝이 나올 때까지 거듭 내린다.
  await expect(async () => {
    await rows(page).last().scrollIntoViewIfNeeded();
    await expect(rows(page)).toHaveCount(recount(RECENT_AREAS).length, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await workReady(page);
  expect(Math.max(...asked)).toBeLessThanOrEqual(100);
  const ids = await rows(page)
    .locator('[data-notice]')
    .evaluateAll((all) => all.map((button) => button.getAttribute('data-notice')));
  expect(ids).toEqual(recount(RECENT_AREAS).map(({ wire }) => wire.auctionAttemptId));
});

test('조건을 바꾸는 동안 앞 조건의 공고를 섞지 않고, 빈 목록도 다 읽은 답으로 선다', async ({
  page
}) => {
  await openWork(page);
  const { promise: arrival, resolve: arrive } = Promise.withResolvers<void>();
  await page.route('**/api/v1/auctions?*', async (route) => {
    await arrival;
    await route.fallback();
  });
  await nameSearch(page).fill('없는이름');
  await expect(tile(page, 'list').getByText('공고를 불러오는 중')).toBeAttached();
  await expect(rows(page)).toHaveCount(0);
  arrive();
  await expect(tile(page, 'list')).toContainText('조건에 맞는 공고가 없어요');
  await workReady(page);
  await clear(page).click();
  await expectTotal(page, RECENT);
  await expect(rows(page)).toHaveCount(recount(RECENT).length);
});

test('조건을 걸어도 초기화가 칩을 덮지 않아 같은 칩을 다시 눌러 그 조건만 푼다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  await openWork(page);
  await chip(page, 'floor-88').click();
  await chip(page, 'fresh').click();
  await expect(clear(page)).toBeVisible();
  // 가려진 칩은 여기서 눌리지 않는다. Playwright는 누를 자리가 다른 것에 덮여 있으면 실패한다.
  await chip(page, 'floor-88').click();
  await expect(chip(page, 'floor-88')).toHaveAttribute('aria-pressed', 'false');
  await expect(chip(page, 'fresh')).toHaveAttribute('aria-pressed', 'true');
});

test('칩이 줄을 넘치면 넘기는 단추와 세로 휠로 끝의 하한율 88%까지 닿고 건수대로 걸린다', async ({
  page
}) => {
  await openWork(page, { search: '?item=육류,수산물,농산물' });
  const last = chip(page, 'floor-88');
  const next = page.getByRole('button', { name: '다음 조건 보기' });
  const list = page.locator('#main-content [data-slot="notices-scroll"]');
  const before = await list.boundingBox();
  await expect(last).not.toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(next).toHaveCount(0);
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: '앞 조건 보기' }).click();
  await expect(next).toBeVisible();
  await chip(page, 'recent').hover();
  await page.mouse.wheel(0, 900);
  await expect(next).toHaveCount(0);
  const count = (await last.locator('[data-slot="held-count"]').innerText()).trim();
  await last.click();
  await expect(total(page)).toHaveText(`마감 순 ${count}건`);
  expect(await list.boundingBox()).toEqual(before);
});

test('여러 시도에 있는 지역 이름을 적고 Enter를 누르면 대신 고르지 않고 이름 줄로 초점을 옮긴다', async ({
  page
}) => {
  await openWork(page);
  await nameSearch(page).fill('동구');
  const lines = page.getByRole('list', { name: '지역·품목으로 보기' }).getByRole('button');
  expect(await lines.count()).toBeGreaterThan(1);
  await nameSearch(page).press('Enter');
  await expect(lines.first()).toBeFocused();
  // 같은 Enter가 옮겨 간 단추까지 누르지 않는다.
  await expect(lines).not.toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('area')).toBeNull();
});

test('지역 이름을 적고 Enter를 누르면 그 지역으로 거르고, Esc는 이름 줄만 닫는다', async ({
  page
}) => {
  await openWork(page);
  await nameSearch(page).fill('부산');
  const lines = page.getByRole('list', { name: '지역·품목으로 보기' });
  await expect(lines).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(lines).toHaveCount(0);
  await expect(nameSearch(page)).toBeFocused();
  await expect(nameSearch(page)).toHaveValue('부산');
  await nameSearch(page).fill('서울');
  await expect(lines).toBeVisible();
  await page.keyboard.press('Enter');
  await expectTotal(page, {
    ...RECENT_KINDS,
    eligibilityArea: [idOf('서울/전체')],
    eligibilityUnknown: 'exclude'
  });
});
