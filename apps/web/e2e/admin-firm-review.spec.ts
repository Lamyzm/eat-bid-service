/**
 * @module 책임: 운영 업체 성적 화면(`/admin/firms/[id]/review`, #1176)이 옛 성적 화면의 운영자 기능을 그대로 하는지 검사한다 — 업체 둘러보기
 * 막대(검색·최근 본 업체 칩)가 업체 성적 화면 사이를 옮기고, 보여 주기·인쇄가 운영 틀의 왼쪽 메뉴와 위 머리까지 뺐다가 Esc로 돌리며, 다시
 * 계산한 성적의 기간 단추·직접 고르기(shadcn Select)·계산하기가 돈다. 장부·검색·값 확인은 fixture 서버의 합성 표본이다.
 */
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { RESET_PATH } from './support/cache-observability';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

const CHECKED_FIRM = '/admin/firms/7701/review';
const UNCHECKED_FIRM = '/admin/firms/7702/review';

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function resetFixture(request: APIRequestContext) {
  const origin = String(test.info().config.metadata.fixtureOrigin);
  expect((await request.get(`${origin}${RESET_PATH}`)).status()).toBe(204);
}

for (const width of [1366, 1920]) {
  test(`${width}폭에서 운영 업체 성적 화면은 제목·업체 막대·업체 머리 줄이 겹치지 않고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto(UNCHECKED_FIRM);
    await expect(page.getByRole('heading', { name: '성적', level: 1 })).toBeVisible();
    await expect(page.locator('[data-slot="review-firm"]')).toContainText('다라유통');
    // 옛 성적 화면의 `둘러보기` 글 자리에 업체 화면으로 돌아가는 링크가 선다.
    await expect(page.getByRole('link', { name: '업체 홈' })).toHaveAttribute(
      'href',
      '/admin/firms/7702'
    );
    // 최근 본 업체가 계약의 상한(열 곳)까지 찬 계정이어도 막대가 제목·머리 줄과 겹치지 않아야 한다.
    await expect(page.getByRole('group', { name: '최근 본 업체' }).getByRole('link')).toHaveCount(
      10
    );
    const boxes = await Promise.all(
      [
        page.getByRole('heading', { level: 1 }),
        page.getByRole('group', { name: '업체 둘러보기' }),
        page.locator('[data-slot="review-firm"]')
      ].map(async (locator) => {
        const box = await locator.boundingBox();
        if (box === null) throw new Error('머리 줄 요소가 화면에 없다');
        return box;
      })
    );
    for (let i = 0; i < boxes.length; i += 1)
      for (let j = i + 1; j < boxes.length; j += 1)
        expect(overlaps(boxes[i]!, boxes[j]!), `${i}·${j} 겹침`).toBe(false);
    // 위 머리(sticky)와도 겹치지 않는다.
    const header = await page.getByRole('banner').boundingBox();
    if (header !== null)
      for (const box of boxes) expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('업체 막대에서 업체를 검색해 고르면 그 업체의 성적 화면으로 가고 최근 본 업체 맨 앞에 선다', async ({
  page,
  request
}) => {
  await resetFixture(request);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(CHECKED_FIRM);
  const bar = page.getByRole('group', { name: '업체 둘러보기' });
  await expect(bar.getByRole('link', { name: '가나식품' })).toHaveAttribute('aria-current', 'page');
  await bar.getByLabel('업체 검색').fill('다라');
  await page.getByRole('option', { name: /다라유통/ }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702\/review$/u);
  // 앞 업체의 화면이 숨은 채 남을 수 있어 이름으로 거른다.
  await expect(
    page.locator('[data-slot="review-firm"]').filter({ hasText: '다라유통' })
  ).toBeVisible();
  // 고른 업체가 칩 맨 앞에 서고, 지금 보는 업체로 알린다.
  const chips = page.getByRole('group', { name: '최근 본 업체' }).getByRole('link');
  await expect(chips.first()).toHaveText('다라유통');
  await expect(chips.first()).toHaveAttribute('aria-current', 'page');
  await expect(chips.first()).toHaveAttribute('href', '/admin/firms/7702/review');
  // 칩을 누르면 앞 업체로 돌아온다.
  await chips.nth(1).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7701\/review$/u);
  await expect(
    page.locator('[data-slot="review-firm"]').filter({ hasText: '가나식품' })
  ).toBeVisible();
});

test('주소의 업체 번호가 숫자가 아니거나 없는 업체면 성적 판 대신 찾는 화면이 없다고 알린다', async ({
  page
}) => {
  for (const path of ['/admin/firms/abc/review', '/admin/firms/9999/review']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '찾는 화면이 없어요', level: 1 })).toBeVisible();
    await expect(page.locator('[data-slot="review-firm"]')).toHaveCount(0);
  }
});

test('말 옆 물음표를 누르면 그 말의 뜻이 뜨고 Esc로 닫히며 초점이 단추로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UNCHECKED_FIRM);
  await expect(page.locator('[data-slot="term-help"]').first()).toBeVisible();
  const terms = [
    ['eatbid 값', '그달이 시작되기 전에 계산해 둔 값이에요.'],
    ['낙찰', 'eatbid 값이 있는 공고 가운데 낙찰로 끝난 공고 수예요.'],
    ['낙찰 비율', '하한 위 비율과 낙찰 비율에는 유찰과 결과 모름 공고를 넣지 않아요.']
  ] as const;
  for (const [term, text] of terms) {
    const name = `${term} 풀이`;
    const trigger = page.getByRole('button', { name, exact: true });
    const panel = page.getByRole('dialog', { name, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(panel).toContainText(text);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});

test('표 머리의 말 풀이는 숫자를 가리지 않게 위로 열린다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UNCHECKED_FIRM);
  const name = '낙찰 풀이';
  const trigger = page.getByRole('button', { name, exact: true });
  const panel = page.getByRole('dialog', { name, exact: true });
  await trigger.click();
  // 열리는 동안 자리가 잡히므로 값이 맞을 때까지 다시 잰다.
  await expect
    .poll(async () => {
      const [button, box] = [await trigger.boundingBox(), await panel.boundingBox()];
      return button !== null && box !== null && box.y + box.height <= button.y;
    })
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('기간 고르개는 고른 달 수를 주소에 남기고 그만큼 달을 그린다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UNCHECKED_FIRM);
  const trend = page.locator('[data-slot="month-trend"]');
  await expect(trend.locator('li')).toHaveCount(6);
  await trend.getByRole('link', { name: '12달' }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702\/review\?months=12$/u);
  await expect(page.locator('[data-slot="month-trend"]').locator('li')).toHaveCount(12);
});

test('운영자가 업체를 보여 주거나 인쇄하면 운영 자리(업체 막대·같은 번호 업체·값 종류·운영 메뉴·위 머리)가 빠지고 Esc로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // 다시 계산한 성적이 없는 업체다. 성적이 있으면 보여 줄 때 장부 판 대신 그 판이 남는다(아래 시험).
  await page.goto(UNCHECKED_FIRM);
  const show = page.getByRole('button', { name: '보여 주기' });
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  const operatorParts = [
    page.getByPlaceholder('사업자번호나 이름'),
    page.locator('[data-slot="value-kinds"]').first(),
    page.getByRole('navigation', { name: '운영 메뉴', exact: true }),
    page.getByRole('button', { name: '명령 검색' }),
    page.getByRole('link', { name: '업체 홈' }),
    page.locator('[data-slot="firm-check"]')
  ];
  for (const part of operatorParts) await expect(part.first()).toBeVisible();

  await show.click();
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  for (const part of operatorParts) await expect(part.first()).toBeHidden();
  // 업체 이름·번호와 성적 판은 남는다.
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('다라유통');
  await expect(page.locator('[data-slot="review-business"]')).toBeVisible();

  // 말 풀이를 닫는 Esc는 풀이만 닫는다. 보여 주기까지 꺼지면 상대 앞에 운영 자리가 뜬다.
  const term = page.getByRole('button', { name: 'eatbid 값 풀이', exact: true });
  await term.click();
  const termPanel = page.getByRole('dialog', { name: 'eatbid 값 풀이', exact: true });
  await expect(termPanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(termPanel).toBeHidden();
  await expect(show).toHaveAttribute('aria-pressed', 'true');

  // 기간을 바꿔 주소가 바뀌어도 보여 주기는 이어진다. 꺼지면 상대 앞에 운영 자리가 다시 뜬다.
  await page
    .getByRole('navigation', { name: '달별 낙찰 기간' })
    .getByRole('link', { name: '3달' })
    .click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702\/review\?months=3$/u);
  // 새 판이 그려진 뒤에 숨김을 본다. 사라진 옛 요소의 숨김으로 통과하지 않게 한다.
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('다라유통');
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  for (const part of operatorParts) await expect(part.first()).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('navigation', { name: '운영 메뉴', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('navigation', { name: '운영 메뉴', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeHidden();
  await expect(show).toBeHidden();
  await expect(page.locator('[data-slot="value-kinds"]').first()).toBeHidden();
  await expect(page.getByRole('navigation', { name: '달별 낙찰 기간' })).toBeHidden();
  await expect(page.locator('[data-slot="review-business"]')).toBeVisible();
});

test('보여 주기를 켠 채 뒤로 가면 도착한 운영 화면의 왼쪽 메뉴와 위 머리가 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/firms/7702');
  await page.getByRole('link', { name: '성적 보기' }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702\/review$/u);
  await page.getByRole('button', { name: '보여 주기' }).click();
  await expect(page.getByRole('navigation', { name: '운영 메뉴', exact: true })).toBeHidden();

  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/firms\/7702$/u);
  // 떠난 성적 화면은 숨은 사본으로 DOM에 남는다. 그 사본의 보여 주기 표시가 도착한 화면의 틀을 가리면 안 된다.
  await expect(page.getByRole('navigation', { name: '운영 메뉴', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '명령 검색' })).toBeVisible();
});

test('운영자가 계산한 업체는 실제와 모델마다 이 값을 넣었다면 낙찰을 보고, 보여 줄 때는 그 판에서 운영 사실과 장부 판만 빠진다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(CHECKED_FIRM);
  const check = page.locator('[data-slot="firm-check"]');
  await expect(check.getByRole('heading', { name: '다시 계산한 성적' })).toBeVisible();
  await expect(check.locator('[data-slot="score-verdict"]')).toHaveText('eatbid 값이 나아요');
  // 실제 한 줄과 모델 셋(K2·V6·B0)이고, 이번 달 선정은 K2 줄에만 붙는다.
  const lines = check.locator('[data-slot="check-line"]');
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(1)).toHaveAttribute('data-selected', 'true');
  await expect(lines.nth(1)).toContainText('12월 선정');
  await expect(lines.nth(1)).toContainText('15건');
  // V6는 넣은 11달 가운데 10달만 셌으므로 같은 달 실제를 함께 든다.
  await expect(lines.nth(2)).toContainText('11개월 중 10개월 기준 · 같은 달 실제 낙찰 8건');
  await expect(check.locator('[data-slot="check-selection"]')).toContainText(
    '다시 계산한 낙찰은 K2 9건, V6 8건, B0 5건이에요.'
  );
  // 값을 못 낸 칸과 공고를 넣지 않은 달은 빈칸이 아니라 이유를 적는다.
  await expect(check).toContainText('직전 3개월 입찰 공고가 적어요');
  await expect(check).toContainText('이 달에는 하한 90% 공고에 입찰하지');
  await expect(check.locator('[data-slot="check-total"]')).toContainText('15건11,682만 원');
  const facts = check.locator('[data-slot="check-facts"]');
  await expect(facts).toContainText('영업 준비 먹힘');
  await expect(facts).toContainText('sel-2026-12-16');
  const recalc = check.getByRole('button', { name: '다시 계산하기' });
  await expect(recalc).toBeVisible();

  await page.getByRole('button', { name: '보여 주기' }).click();
  await expect(check.locator('[data-slot="score-verdict"]')).toBeVisible();
  await expect(check.locator('[data-slot="check-selection"]')).toBeVisible();
  await expect(facts).toBeHidden();
  await expect(recalc).toBeHidden();
  // 장부 판의 표지는 다른 규칙이라 상대 앞에 두 표지가 엇갈리지 않게 뺀다.
  await expect(page.locator('[data-slot="review-business"]')).toBeHidden();
  expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
});

test('운영자가 3년을 고르면 아직 계산하지 않은 기간이라 3년 계산하기를 보이고, 직접 고르기의 달 목록은 shadcn Select로 고른다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(CHECKED_FIRM);
  const check = page.locator('[data-slot="firm-check"]');
  const periods = check.getByRole('navigation', { name: '다시 계산한 성적 기간' });
  await expect(periods.getByRole('link', { name: '지난 1년' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await periods.getByRole('link', { name: '3년' }).click();
  await expect(page).toHaveURL(/checkFrom=/);
  await expect(check).toContainText('3년 성적은 아직 계산하지 않았어요.');
  await expect(check.getByRole('button', { name: '3년 성적 계산하기' })).toBeVisible();
  await expect(periods.getByRole('link', { name: '3년' })).toHaveAttribute('aria-current', 'page');
  await periods.getByRole('link', { name: '지난 1년' }).click();
  await expect(check.locator('[data-slot="check-line"]')).toHaveCount(4);
  // 직접 고르기를 열면 앞 기간 선택이 풀리고, 조회하기 전까지 앞 기간의 성적을 숨긴다.
  await check.getByRole('button', { name: '직접 고르기' }).click();
  await expect(check.getByRole('button', { name: '직접 고르기' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  await expect(periods.getByRole('link', { name: '지난 1년' })).not.toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(check.locator('[data-slot="check-line"]')).toHaveCount(0);
  // 브라우저 기본 select가 아니라 이름 붙은 콤보박스 둘이다. 2025년 6월부터면 2년을 계산해야 그 범위가 선다.
  await expect(check.locator('select')).toHaveCount(0);
  await check.getByRole('combobox', { name: '시작 월' }).click();
  await page.getByRole('option', { name: '2025년 6월' }).click();
  await check.getByRole('button', { name: '조회하기' }).click();
  await expect(page).toHaveURL(/checkFrom=2025-06/);
  await expect(check).toContainText('2년 성적은 아직 계산하지 않았어요.');
});

test('운영자가 계산하지 않은 업체를 계산하기로 넣으면 그 칸이 계산 중으로 바뀐다', async ({
  page,
  request
}) => {
  await resetFixture(request);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UNCHECKED_FIRM);
  const check = page.locator('[data-slot="firm-check"]');
  await expect(check).toContainText('아직 계산한 적이 없어요.');
  await check.getByRole('button', { name: '계산하기' }).click();
  // 넣은 뒤 서버 화면을 다시 받는다. dev 렌더가 느려 기본 대기보다 길게 둔다.
  await expect(check.locator('[data-slot="check-waiting"]')).toContainText('계산 중', {
    timeout: 20_000
  });
  await expect(check).toContainText('곧 계산을 시작해요.');
  await expect(check.getByRole('button', { name: '새로고침' })).toBeVisible();
});

test('업체 화면에서 업체 막대로 업체를 옮기고 성적 보기를 누르면 그 업체의 운영 성적 화면이 열리며 업체 홈 링크로 돌아온다', async ({
  page,
  request
}) => {
  await resetFixture(request);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin/firms/7701');
  await expect(page.getByRole('heading', { name: '가나식품', level: 1 })).toBeVisible();
  const bar = page.getByRole('group', { name: '업체 둘러보기' });
  await expect(bar.getByRole('link', { name: '가나식품' })).toHaveAttribute('aria-current', 'page');
  await bar.getByRole('link', { name: '다라유통' }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702$/u);
  await expect(page.getByRole('heading', { name: '다라유통', level: 1 })).toBeVisible();
  // 옛 성적 화면(`/review?firm=`)이 아니라 이 업체의 운영 성적 화면으로 간다.
  await page.getByRole('link', { name: '성적 보기' }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702\/review$/u);
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('다라유통');
  await page.getByRole('link', { name: '업체 홈' }).click();
  await expect(page).toHaveURL(/\/admin\/firms\/7702$/u);
});
