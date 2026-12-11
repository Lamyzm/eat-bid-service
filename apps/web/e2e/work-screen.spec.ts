/**
 * @module 책임: 넣을 공고(#241 정본)가 폭과 사업장 수마다 첫 화면에 정해진 공고 줄 수를 들이고, 누를 수 있는 것이 마감일 칩·메뉴와
 * 공고 상세로 가는 공고 줄뿐이며, 사업장 이름을 자르거나 문서를 옆으로 밀지 않는지 검사한다. 이 route는 RSC가 서버에서 공고 한 장과 사업장 목록을
 * 조회하므로 fixture 서버가 응답한다. 운영자·사업장 수는 세션 쿠키 값(`fixture-owner-N`)으로 고른다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  OWNER_SESSION_COOKIE_PREFIX,
  SESSION_COOKIE_NAME,
  signedInStorageState
} from './support/session-fixture';
import { VIEWPORT_WIDTH } from './support/viewports';

const HEIGHT = 768;
const FIVE = ['오뚜기축산', '신성유통', '한빛정육', '대성미트', '청솔식품'];

/** 앱 창 맨 위에서 첫 화면 안에 온전히 들어온 공고 줄 수다. */
async function rowsAboveFold(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      [...document.querySelectorAll('[data-slot="notice-row"]')].filter(
        (row) => row.getBoundingClientRect().bottom <= window.innerHeight
      ).length
  );
}

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function openWork(page: Page, width: number) {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.goto('/work');
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();
  await expect(page.getByRole('group', { name: '마감일' })).toBeVisible();
}

// 정본(screen-system §10.5)의 첫 화면 공고 줄 수다(1366 2곳·5곳 5줄, 1024 2곳 5줄·5곳 3줄, 683 2곳 3줄·5곳 1줄 이상).
// 위 머리(69px, #305)가 PC에도 서면서 옛 기준보다 한 줄씩(1024·5곳은 머리 높이가 줄 경계를 둘 넘어 두 줄) 줄었다. 넣을 공고 새 시안(#312)이 다시 정한다.
const FOLD = [
  { businesses: 2, width: 1366, rows: 5 },
  { businesses: 5, width: 1366, rows: 5 },
  { businesses: 2, width: VIEWPORT_WIDTH.lg, rows: 5 },
  { businesses: 5, width: VIEWPORT_WIDTH.lg, rows: 3 },
  { businesses: 2, width: 683, rows: 3 },
  { businesses: 5, width: 683, rows: 1 }
] as const;

for (const businesses of [2, 5] as const) {
  test.describe(`사업장 ${businesses}곳`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${businesses}`)
    });

    for (const fold of FOLD.filter((entry) => entry.businesses === businesses)) {
      test(`${fold.width}×768에서 첫 화면에 공고 줄을 ${fold.rows}줄 이상 들이고 이름을 자르거나 문서를 밀지 않는다`, async ({
        page
      }) => {
        await openWork(page, fold.width);
        expect(await rowsAboveFold(page)).toBeGreaterThanOrEqual(fold.rows);
        expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
        const panel = page.getByRole('complementary', { name: '10월 값' });
        for (const name of FIVE.slice(0, businesses)) {
          const label = panel.getByText(name, { exact: true });
          await expect(label).toBeVisible();
          expect(await label.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
        }
      });
    }
  });
}

test.describe('운영자 사업장 2곳', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

  test('이달 하한 90% 값은 판에, 88% 값은 묶음 머리에 사업장마다 기초금액 대비 %로 보인다', async ({
    page
  }) => {
    await openWork(page, 1366);
    await expect(page.getByText('10월 21일 (수) 저녁 7시 기준')).toBeVisible();
    const panel = page.getByRole('complementary', { name: '10월 값' });
    await expect(panel).toContainText('하한 90%');
    await expect(panel).toContainText('오뚜기축산88.641%');
    await expect(panel).toContainText('신성유통89.010%');
    const group88 = page.getByRole('region', { name: '하한 88% 3건' });
    await expect(group88.getByRole('list', { name: '사업장별 값' })).toContainText(
      '오뚜기축산86.724%'
    );
    await expect(group88.getByRole('list', { name: '사업장별 값' })).toContainText(
      '신성유통87.164%'
    );
    await expect(group88).toContainText('장유고등학교');
    await expect(page.getByRole('region', { name: '하한 90% 16건' })).toContainText(
      '김해삼성초등학교'
    );
  });

  test('마감일 칩은 내일부터이고 고르면 그날 공고로 바뀐다', async ({ page }) => {
    await openWork(page, 1366);
    const chips = page.getByRole('group', { name: '마감일' }).getByRole('button');
    // 칩의 이름은 날과 건수 사이를 띄워 "내일 22일 (목) 19건"으로 읽힌다.
    for (const [index, name] of [
      '내일 22일 (목) 19건',
      '23일 (금) 16건',
      '26일 (월) 17건',
      '27일 (화) 2건',
      '28일 (수) 1건'
    ].entries())
      await expect(chips.nth(index)).toHaveAccessibleName(name);
    await expect(chips.first()).toHaveAttribute('aria-current', 'true');
    await chips.nth(1).click();
    await expect(chips.nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('region', { name: '하한 88% 1건' })).toContainText('분성중학교');
    await expect(page.getByText('장유고등학교')).toHaveCount(0);
  });

  test('운영자 업체 막대 밖의 본문에서 누를 수 있는 것은 마감일 칩과 공고 상세로 가는 공고 줄뿐이고 복사 단추가 없다', async ({
    page
  }) => {
    await openWork(page, 1366);
    const screen = page.locator('[data-slot="work-screen"]');
    const chips = page.getByRole('group', { name: '마감일' }).getByRole('button');
    await expect(chips).toHaveCount(5);
    // 운영자 업체 막대의 단추는 최근 본 업체 칩 둘뿐이다. 둘러보지 않을 때는 `내 업체로`가 없다.
    const tools = page.getByRole('group', { name: '업체 둘러보기' });
    await expect(tools.getByRole('button')).toHaveCount(2);
    await expect(screen.getByRole('button')).toHaveCount(5 + 2);
    // 공고 줄은 통째로 그 공고 상세로 가는 링크다(#820). 본문의 링크는 공고 줄뿐이다.
    const rows = screen.locator('[data-slot="notice-row"]');
    const rowCount = await rows.count();
    expect(rowCount).toBeGreaterThan(0);
    await expect(screen.getByRole('link')).toHaveCount(rowCount);
    await expect(rows.first().getByRole('link')).toHaveAttribute('href', /^\/auctions\/\d+$/);
    await expect(screen.getByRole('textbox')).toHaveCount(0);
    // 본문 밖에서 누를 수 있는 것은 위 머리의 로고·메뉴(넣을 공고가 지금 화면)·계정뿐이다. 오른쪽 도구 줄은 없다.
    await expect(page.getByRole('button', { name: '계정 메뉴' })).toBeVisible();
    await expect(page.getByRole('link', { name: '넣을 공고' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(page.getByLabel('전역 바로가기')).toHaveCount(0);
  });
});

test.describe('운영자 업체 둘러보기', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

  test('업체 검색과 최근 본 업체 칩은 제목 줄에 서고 둘러보지 않을 때는 내 업체로가 없다', async ({
    page
  }) => {
    await openWork(page, 1366);
    const heading = await page.getByRole('heading', { name: '넣을 공고', level: 1 }).boundingBox();
    const search = await page.getByRole('combobox', { name: '업체 검색' }).boundingBox();
    // 제목과 검색 칸의 세로 가운데가 같은 줄이다. 따로 한 줄을 차지하면 첫 화면 공고 줄이 한 줄씩 밀린다.
    expect(
      Math.abs(heading!.y + heading!.height / 2 - (search!.y + search!.height / 2))
    ).toBeLessThan(16);
    const recent = page.getByRole('group', { name: '최근 본 업체' });
    await expect(recent.getByRole('button', { name: '가나식품' })).toBeVisible();
    await expect(recent.getByRole('button', { name: '다라유통' })).toBeVisible();
    await expect(page.getByRole('button', { name: '내 업체로' })).toHaveCount(0);
  });

  test('최근 칩을 누르면 그 업체 하나의 값과 둘러보기 줄이 보이고 내 업체로 돌아온다', async ({
    page
  }) => {
    await openWork(page, 1366);
    await page
      .getByRole('group', { name: '최근 본 업체' })
      .getByRole('button', { name: '가나식품' })
      .click();
    await expect(page).toHaveURL(/[?&]firm=7701\b/);
    await expect(page.getByText('가나식품 · 김해시 공고 · 둘러보기')).toBeVisible();
    const panel = page.getByRole('complementary', { name: '10월 값' });
    await expect(panel).toContainText('가나식품88.641%');
    await expect(panel).not.toContainText('신성유통');
    await expect(
      page.getByRole('group', { name: '최근 본 업체' }).getByRole('button', { name: '가나식품' })
    ).toHaveAttribute('aria-current', 'true');
    await page.getByRole('button', { name: '내 업체로' }).click();
    await expect(page).not.toHaveURL(/firm=/);
    await expect(panel).toContainText('오뚜기축산88.641%');
    await expect(page.getByText('· 둘러보기')).toHaveCount(0);
  });

  test('업체를 바꿔 고르면 그 업체가 칩 맨 앞에 서고 새로 고쳐도 남는다', async ({ page }) => {
    await openWork(page, 1366);
    const recent = page.getByRole('group', { name: '최근 본 업체' });
    await recent.getByRole('button', { name: '다라유통' }).click();
    await expect(page).toHaveURL(/[?&]firm=7702$/);
    await expect(page.getByText('다라유통 · 창원시, 경남 공고 · 둘러보기')).toBeVisible();
    await expect(recent.getByRole('button').first()).toHaveText('다라유통');
    await page.reload();
    await expect(
      page.getByRole('group', { name: '최근 본 업체' }).getByRole('button').first()
    ).toHaveText('다라유통');
  });

  test('검색 칸에 이름 일부를 적으면 후보가 사업자번호·최근 개찰일과 함께 뜨고 고르면 그 업체를 둘러본다', async ({
    page
  }) => {
    await openWork(page, 1366);
    await page.getByRole('combobox', { name: '업체 검색' }).fill('가나');
    const option = page.getByRole('option', { name: /가나식품/ });
    await expect(option).toContainText('900-00-00016');
    await expect(option).toContainText('마지막 개찰 2026년 10월 20일 · 김해시 공고');
    await option.click();
    await expect(page).toHaveURL(/[?&]firm=7701\b/);
    await expect(page.getByText('가나식품 · 김해시 공고 · 둘러보기')).toBeVisible();
  });

  test('모르는 업체 번호로 열면 그 업체를 찾지 못했다고 말하고 막대와 내 업체로는 남는다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: HEIGHT });
    await page.goto('/work?firm=999');
    await expect(
      page.getByText('그런 업체를 찾지 못했어요. 업체 검색에서 다시 고르세요.')
    ).toBeVisible();
    await expect(page.getByRole('combobox', { name: '업체 검색' })).toBeVisible();
    await expect(page.getByRole('button', { name: '내 업체로' })).toBeVisible();
  });
});

test.describe('운영자가 아닌 계정', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1') });

  test('운영자가 아니면 업체 막대가 없다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: HEIGHT });
    await page.goto('/work');
    await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();
    await expect(page.getByRole('combobox', { name: '업체 검색' })).toHaveCount(0);
  });
});

test('휴대폰 폭에서도 넣을 공고가 문서를 가로로 밀지 않고 메뉴는 머리 막대에서 연다', async ({
  page
}) => {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${OWNER_SESSION_COOKIE_PREFIX}5`,
      url: 'http://127.0.0.1'
    }
  ]);
  await page.setViewportSize({ width: VIEWPORT_WIDTH.phone, height: 812 });
  await page.goto('/work');
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();
  await expect(page.locator('[data-slot="workspace-header"]')).toBeVisible();
  expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
});
