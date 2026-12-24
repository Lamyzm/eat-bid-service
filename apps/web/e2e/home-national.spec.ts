/**
 * @module 책임: 새 홈의 `전국 현황판`(#1182)을 실제 브라우저에서 열어, 단추·지도·시군구 타일·목록의 건수가 원천 줄을 다시 센 수와 맞는지와 볼 소식과 지역을 고르고
 * 되돌리는 일을 확인한다. 목록은 `home-national-feed.spec.ts`가, 늦음과 빈 상황은 `home-national-states.spec.ts`가 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_SIDOS } from '../src/app/(workspace)/home/__fixtures__/national-regions';
import { homeReady, openHome, settled, sheet, toggle } from './support/home/home-page';
import {
  board,
  countsOf,
  groups,
  items,
  listedCount,
  listTitle,
  newsButton,
  numberIn,
  regionOf,
  rows,
  sidoLabels,
  sidoMap,
  sumOf,
  tiles
} from './support/home/national-board';

const OPEN = '?open=national';
const LARGE = { width: 1920, height: 945 };
const NEWS = [
  { name: '모두', of: ({ notices, results }: ReturnType<typeof countsOf>) => notices + results },
  { name: '새 공고', of: ({ notices }: ReturnType<typeof countsOf>) => notices },
  { name: '결과', of: ({ results }: ReturnType<typeof countsOf>) => results }
] as const;

const progress = (page: Page) => sheet(page).locator('[data-slot="tile-sheet-head"] p .sr-only');
/** 지도나 타일 머리의 `지역 미표시 18건`이 말하는 건수다. 글이 없으면 0건이다. */
async function unplacedIn(page: Page, noun: '지역' | '시군구'): Promise<number> {
  const note = board(page)
    .locator('[data-slot="unplaced-count"]')
    .filter({ visible: true, hasText: `${noun} 미표시` });
  return (await note.count()) === 0 ? 0 : numberIn(await note.textContent());
}
const pickSido = (page: Page, name: string) =>
  sidoMap(page)
    .getByRole('button', { name: new RegExp(`^${name} `) })
    .press('Enter');
const tile = (page: Page, name: string) =>
  tiles(page).getByRole('button', { name: new RegExp(`^${name} `) });

test.use({ viewport: { width: 1366, height: 633 } });

test.describe('건수', () => {
  test('접힌 칸의 새 공고·결과 건수와 시도마다 적힌 수가 원천 줄을 센 수와 같다', async ({
    page
  }) => {
    await openHome(page);
    const { notices, results } = countsOf();
    const counts = board(page).locator('[data-slot="national-counts"]');
    await expect(counts.locator('.sr-only')).toHaveText([items(notices), items(results)]);
    for (const { name } of FIXTURE_SIDOS) {
      const inSido = countsOf(regionOf(name));
      await expect(sidoLabels(page).filter({ hasText: name })).toHaveText(
        `${name}${inSido.notices + inSido.results}`
      );
    }
    await expect(board(page).getByRole('button', { name: '전국', exact: true })).toHaveCount(0);
  });

  test('볼 소식마다 단추의 건수 = 지도의 합 + 지역 미표시 = 목록 묶음의 합이다', async ({
    page
  }) => {
    await page.setViewportSize(LARGE);
    await openHome(page, { account: '3-usual-unplaced' });
    // 접힌 칸도 지도에 적힌 수의 합이 전국 건수와 다른 까닭을 말한다.
    const unread = countsOf({ sido: null }, 'unplaced');
    await expect(board(page).locator('[data-slot="national-counts"]')).toContainText(
      `지역 미표시 ${items(both(unread))}`
    );
    await toggle(page, 'national').click();
    await homeReady(page);
    for (const { name, of } of NEWS) {
      const button = newsButton(page, name);
      await button.click();
      await expect(button).toHaveAccessibleName(`${name} ${items(of(countsOf({}, 'unplaced')))}`);
      await expect.poll(() => listedCount(page)).toBe(of(countsOf({}, 'unplaced')));
      const onMap = sumOf(await sidoLabels(page).locator('b').allTextContents());
      const unplaced = await unplacedIn(page, '지역');
      expect(unplaced, name).toBe(of(countsOf({ sido: null }, 'unplaced')));
      expect(unplaced, name).toBeGreaterThan(0);
      expect(onMap + unplaced, name).toBe(of(countsOf({}, 'unplaced')));
    }
  });

  test('시도를 고르면 타일의 합 + 시군구 미표시 = 지도의 그 시도 = 목록 묶음의 합이다', async ({
    page
  }) => {
    await page.setViewportSize(LARGE);
    await openHome(page, { account: '3-usual-unplaced', search: OPEN });
    for (const sido of ['서울', '전남광주']) {
      await pickSido(page, sido);
      await expect(listTitle(page)).toHaveText(`${sido} 전체`);
      for (const { name, of } of NEWS) {
        await newsButton(page, name).click();
        const expected = of(countsOf(regionOf(sido), 'unplaced'));
        await expect.poll(() => listedCount(page)).toBe(expected);
        await expect(sidoLabels(page).filter({ hasText: sido })).toHaveText(`${sido}${expected}`);
        const onTiles = sumOf(
          await tiles(page).locator('[data-slot="sigungu-count"]').allTextContents()
        );
        expect(onTiles + (await unplacedIn(page, '시군구')), `${sido} ${name}`).toBe(expected);
      }
    }
  });
});

test.describe('고르기', () => {
  test('처음에는 전국 목록에 내가 많이 넣은 시도의 타일이 서고, 시도는 하나만 골라지며 전국을 누르면 되돌아간다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    const nation = board(page).getByRole('button', { name: '전국', exact: true });
    await expect(listTitle(page)).toHaveText('전국');
    await expect(nation).toHaveAttribute('aria-pressed', 'true');
    await expect(tiles(page)).toHaveAccessibleName('경남 시군구 고르기');

    for (const name of ['경기', '제주']) {
      await pickSido(page, name);
      await expect(listTitle(page)).toHaveText(`${name} 전체`);
      await expect(tiles(page)).toHaveAccessibleName(`${name} 시군구 고르기`);
      await expect(sidoMap(page).getByRole('button', { pressed: true })).toHaveAccessibleName(
        new RegExp(`^${name} `)
      );
      await expect(nation).toHaveAttribute('aria-pressed', 'false');
    }
    await nation.click();
    await expect(listTitle(page)).toHaveText('전국');
    await expect(sidoMap(page).getByRole('button', { pressed: true })).toHaveCount(0);
    // 보던 시도의 타일은 그대로다.
    await expect(tiles(page)).toHaveAccessibleName('제주 시군구 고르기');
  });

  test('시군구는 여러 곳을 켤 수 있고, 제목·개찰 진행·목록이 켠 곳만 말하며 경남 전체로 되돌아간다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    // 전국을 보는 중에 타일을 바로 눌러도 그 시군구가 골라진다.
    await tile(page, '김해시').click();
    await expect(listTitle(page)).toHaveText('경남 김해시');
    await expect.poll(() => listedCount(page)).toBe(both(countsOf(regionOf('경남', '김해시'))));

    await tile(page, '창원시').click();
    const picked = countsOf(regionOf('경남', '김해시', '창원시'));
    await expect(listTitle(page)).toHaveText('경남 김해시, 창원시');
    await expect.poll(() => listedCount(page)).toBe(both(picked));
    await expect(progress(page)).toHaveText(
      `오늘 개찰 ${items(picked.openings)} 중 ${items(picked.openings - picked.opened)} 남음`
    );
    const elsewhere = rows(page).filter({ hasNotText: /김해시|창원시/ });
    await expect(elsewhere).toHaveCount(0);

    await tile(page, '진주시').click();
    await expect(listTitle(page)).toHaveText('경남 김해시, 창원시 외 1곳');
    await tile(page, '진주시').click();
    await expect(listTitle(page)).toHaveText('경남 김해시, 창원시');

    await board(page).getByRole('button', { name: '경남 전체' }).click();
    await expect(listTitle(page)).toHaveText('경남 전체');
    await expect(tiles(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect.poll(() => listedCount(page)).toBe(both(countsOf(regionOf('경남'))));
  });

  test('볼 소식을 바꾸면 고른 지역은 그대로이고 목록에 그 소식만 남으며, 고른 단추를 다시 눌러도 그대로다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    await pickSido(page, '경남');
    await newsButton(page, '결과').click();
    await expect(listTitle(page)).toHaveText('경남 전체');
    await expect(groups(page).getByRole('heading', { name: /새 공고/ })).toHaveCount(0);
    await expect.poll(() => listedCount(page)).toBe(countsOf(regionOf('경남')).results);
    await newsButton(page, '결과').click();
    await expect(newsButton(page, '결과')).toHaveAttribute('aria-pressed', 'true');

    await newsButton(page, '새 공고').click();
    await expect(groups(page).getByRole('heading', { name: /결과/ })).toHaveCount(0);
    await expect.poll(() => listedCount(page)).toBe(countsOf(regionOf('경남')).notices);
  });

  test('소식이 없는 시군구를 고르면 목록이 비었다고 말하고, 단추로 되돌아간다', async ({
    page
  }) => {
    const quiet = FIXTURE_SIDOS.find(({ name }) => name === '경남')!.sigungus.find(
      ([, name]) => countsOf(regionOf('경남', name)).results === 0
    )!;
    await openHome(page, { search: OPEN });
    await newsButton(page, '결과').click();
    await tile(page, quiet[1]).click();
    await expect(listTitle(page)).toHaveText(`경남 ${quiet[1]}`);
    await expect(sheet(page)).toContainText('들어온 결과가 아직 없어요');
    await expect(rows(page)).toHaveCount(0);
    await board(page).getByRole('button', { name: '전국', exact: true }).click();
    await expect(rows(page).first()).toBeVisible();
  });
});

test.describe('지도', () => {
  test('작은 시도의 도형이나 이름표를 눌러도 그 시도가 골라지고, 도(道)의 이름표가 그 도형을 덮지 않는다', async ({
    page
  }) => {
    // 이름표가 붙는 지도 가운데 가장 작은 쪽이라 이름표가 도형을 가장 많이 가린다.
    await page.setViewportSize({ width: 1280, height: 585 });
    await openHome(page, { search: OPEN });
    const cities = ['서울', '인천', '세종', '대전', '대구', '울산', '부산'];
    for (const name of cities) {
      const shape = sidoMap(page).getByRole('button', { name: new RegExp(`^${name} `) });
      const covering = await shape.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const over = new Set<string>();
        for (let y = box.top; y < box.bottom; y += 1)
          for (let x = box.left; x < box.right; x += 1) {
            const [top, ...under] = document.elementsFromPoint(x, y);
            const label = top?.closest('[data-slot="sido-labels"] > span');
            if (label && under.some((other) => element.contains(other)))
              over.add(label.firstChild!.textContent!);
          }
        return [...over];
      });
      expect(covering.filter((label) => !cities.includes(label))).toEqual([]);
      const box = (await shape.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(listTitle(page)).toHaveText(`${name} 전체`);
    }
    // 서울 이름표 아래의 도형은 대부분 경기다.
    for (const name of ['경기', '서울']) {
      const label = sidoLabels(page).filter({ hasText: name });
      await label.click();
      await expect(listTitle(page)).toHaveText(`${name} 전체`);
      await expect(label).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(label).toHaveCSS('opacity', '1');
    }
  });

  test('키보드로 지도를 옮기면 초점 고리가 맨 위에 그려지고 이름표에도 초점이 보인다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    const ring = sidoMap(page).locator('.sido-map-focus');
    await expect(ring).toBeHidden();
    await board(page).getByRole('button', { name: '전국', exact: true }).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await expect(ring).toBeVisible();
    const focused = await sidoMap(page)
      .getByRole('button')
      .evaluateAll((all) => all.find((each) => each === document.activeElement)?.ariaLabel ?? '');
    const [name = ''] = focused.split(' ');
    await expect(sidoLabels(page).and(page.locator('[data-focused]'))).toContainText(name);
    await page.keyboard.press('Enter');
    await expect(listTitle(page)).toHaveText(`${name} 전체`);
  });
});

test.describe('휴대폰', () => {
  test('지도 대신 지역 고르기로 시도를 고르고, 가로로 넘기는 시군구에서 여러 곳을 켠다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await openHome(page);
    await toggle(page, 'national').click();
    await homeReady(page);
    await expect(sidoMap(page)).toBeHidden();
    const picker = board(page).getByRole('combobox', { name: '지역' });
    await expect(picker).toContainText('전국');
    await picker.click();
    await page.getByRole('option', { name: '경기' }).click();
    await expect(listTitle(page)).toHaveText('경기 전체');
    await expect(picker).toContainText('경기');
    await tile(page, '수원시').click();
    await tile(page, '화성시').click();
    await expect(listTitle(page)).toHaveText('경기 수원시, 화성시');
    await expect
      .poll(() => listedCount(page))
      .toBe(both(countsOf(regionOf('경기', '수원시', '화성시'))));
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    await picker.click();
    await page.getByRole('option', { name: '전국' }).click();
    await expect(listTitle(page)).toHaveText('전국');
  });
});

function both({ notices, results }: ReturnType<typeof countsOf>): number {
  return notices + results;
}
