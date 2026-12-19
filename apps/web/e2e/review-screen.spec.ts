/**
 * @module 책임: 성적 화면(#311·#366·#1147)이 PC 폭에서 사업장이 여럿이면 월별 보고의 사업장 요약 표를 먼저 그리고 폭에 따라 펼침을
 * 표 안 아래·옆 판으로 바꾸는지, 지난 리포트·고른 사업장·기간이 주소에 남는지, 운영자 업체 판이 그대로인지 검사한다. 장부는 fixture 서버가 응답 시각의 오늘에서 거꾸로 깐
 * 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { RESET_PATH } from './support/cache-observability';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}폭에서 사업장이 여럿이면 월별 보고의 사업장 요약 표를 먼저 그리고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/review');
    await expect(page.getByRole('heading', { name: /월 리포트$/, level: 1 })).toBeVisible();
    const picker = page.getByRole('navigation', { name: '사업장' });
    await expect(picker.getByRole('link')).toHaveCount(3);
    await expect(page.locator('[data-slot="monthly-verdict"]')).toContainText('평소 방식 값 없음');
    await expect(page.locator('[data-slot="monthly-business-row"]')).toHaveCount(2);
    // 첫 사업장이 펼쳐져 있고, 사업장 판을 아래로 쌓지 않는다.
    await expect(page.locator('[data-slot="monthly-business-row"]').first()).toHaveAttribute(
      'data-open',
      'true'
    );
    await expect(page.locator('[data-slot="review-business"]')).toHaveCount(0);
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

for (const width of [1366, 1920]) {
  test(`${width}폭에서 리포트 머리 줄(제목·지난 리포트·사업장 고르기)과 운영자 업체 막대가 겹치지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/review');
    await expect(page.getByRole('heading', { name: /월 리포트$/, level: 1 })).toBeVisible();
    const boxes = await Promise.all(
      [
        page.getByRole('heading', { level: 1 }),
        page.getByRole('button', { name: '지난 리포트' }),
        page.getByRole('navigation', { name: '사업장' }),
        page.getByRole('group', { name: '업체 둘러보기' })
      ].map(async (locator) => {
        const box = await locator.boundingBox();
        if (box === null) throw new Error('머리 줄 요소가 화면에 없다');
        return box;
      })
    );
    const overlaps = (a: (typeof boxes)[number], b: (typeof boxes)[number]) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    for (let i = 0; i < boxes.length; i += 1)
      for (let j = i + 1; j < boxes.length; j += 1)
        expect(overlaps(boxes[i]!, boxes[j]!), `${i}·${j} 겹침`).toBe(false);
    // 위 머리(sticky)와도 겹치지 않는다.
    const header = await page.locator('[data-slot="workspace-header"]').boundingBox();
    if (header !== null)
      for (const box of boxes) expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
  });
}

test('1366폭에서 요약 표의 펼치기를 누르면 그 줄 아래에 달별 표가 펼쳐지고 다시 누르면 접힌다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review');
  const second = page.locator('[data-slot="monthly-business-row"]').nth(1);
  const toggle = second.getByRole('button');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const panel = page.locator(`#${await toggle.getAttribute('aria-controls')}`);
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('table')).toContainText('eatbid 값');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
});

test('2560폭에서는 요약 표 옆에 펼친 사업장의 달별 표와 그 달 셈한 공고가 함께 선다', async ({
  page
}) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.goto('/review');
  await expect(page.locator('.monthly-months')).toBeVisible();
  await expect(page.locator('.monthly-notices')).toBeVisible();
  // 표 안 펼침 줄은 감추고 옆 판이 같은 표를 맡는다.
  await expect(page.locator('.monthly-inline')).toBeHidden();
  expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
});

test('지난 리포트를 고르면 그 달이 주소에 남고 제목이 그 달 리포트로 바뀐다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review');
  await page.getByRole('button', { name: '지난 리포트' }).click();
  const items = page.getByRole('menuitem');
  const label = (await items.nth(1).textContent()) ?? '';
  await items.nth(1).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(label.trim());
});

test('말 옆 물음표를 누르면 그 말의 뜻이 뜨고 Esc로 닫히며 초점이 단추로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // 말 풀이는 업체 판(위 석 달 칸)에 남는다. 내 사업장 성적은 월별 보고가 맡는다(#1147).
  await page.goto('/review?firm=7702');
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
  await page.goto('/review?firm=7702');
  // 업체 판에서 표 머리에 선 말은 `낙찰`이다(#1147 전에는 사업장 요약 표의 `eatbid 값`도 표 머리였다).
  for (const term of ['낙찰']) {
    const name = `${term} 풀이`;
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
  }
});

test('기간 고르개는 고른 사업장을 지키며 고른 달 수를 주소에 남기고 그만큼 달을 그린다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review?business=20');
  const trend = page.locator('[data-slot="month-trend"]');
  await expect(trend.locator('li')).toHaveCount(6);
  await trend.getByRole('link', { name: '12달' }).click();
  await expect(page).toHaveURL(/business=20&months=12/);
  await expect(page.locator('[data-slot="month-trend"]').locator('li')).toHaveCount(12);
});

test('운영자가 업체를 보여 주거나 인쇄하면 운영 자리(업체 막대·고르개·같은 번호 업체·값 종류·운영 메뉴·계정)가 빠지고 Esc로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // 다시 계산한 성적이 없는 업체다. 성적이 있으면 보여 줄 때 장부 판 대신 그 판이 남는다(아래 시험).
  await page.goto('/review?firm=7702');
  const show = page.getByRole('button', { name: '보여 주기' });
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  const operatorParts = [
    page.getByPlaceholder('사업자번호나 이름'),
    page.locator('[data-slot="value-kinds"]').first(),
    page.getByRole('navigation', { name: '운영 메뉴' }),
    page.getByText('둘러보기', { exact: true }),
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

  // 날짜와 내 사업장 고르개(우리 사업장 이름)도 빠진다.
  await expect(page.getByRole('navigation', { name: '사업장' })).toBeHidden();

  // 기간을 바꿔 주소가 바뀌어도 보여 주기는 이어진다. 꺼지면 상대 앞에 운영 자리가 다시 뜬다.
  await page
    .getByRole('navigation', { name: '달별 낙찰 기간' })
    .getByRole('link', { name: '3달' })
    .click();
  await expect(page).toHaveURL(/firm=7702/);
  await expect(page).toHaveURL(/months=3/);
  // 새 판이 그려진 뒤에 숨김을 본다. 사라진 옛 요소의 숨김으로 통과하지 않게 한다.
  await expect(page.locator('[data-slot="review-firm"]')).toContainText('다라유통');
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  for (const part of operatorParts) await expect(part.first()).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('navigation', { name: '운영 메뉴' })).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-slot="workspace-header"]')).toBeHidden();
  await expect(show).toBeHidden();
  await expect(page.locator('[data-slot="value-kinds"]').first()).toBeHidden();
  await expect(page.getByRole('navigation', { name: '달별 낙찰 기간' })).toBeHidden();
  await expect(page.locator('[data-slot="review-business"]')).toBeVisible();
});

test('운영자가 계산한 업체는 실제와 모델마다 이 값을 넣었다면 낙찰을 보고, 보여 줄 때는 그 판에서 운영 사실과 장부 판만 빠진다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review?firm=7701');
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

test('운영자가 3년을 고르면 아직 계산하지 않은 기간이라 3년 계산하기를 보이고, 지난 1년으로 돌아오면 성적이 다시 선다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review?firm=7701');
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
  // 2025년 6월부터면 2년을 계산해야 그 범위가 선다.
  await check.getByLabel('시작 월').selectOption('2025-06');
  await check.getByRole('button', { name: '조회하기' }).click();
  await expect(page).toHaveURL(/checkFrom=2025-06/);
  await expect(check).toContainText('2년 성적은 아직 계산하지 않았어요.');
});

test('운영자가 계산하지 않은 업체를 계산하기로 넣으면 그 칸이 계산 중으로 바뀐다', async ({
  page,
  request
}) => {
  expect(
    (
      await request.get(`${String(test.info().config.metadata.fixtureOrigin)}${RESET_PATH}`)
    ).status()
  ).toBe(204);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review?firm=7702');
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
