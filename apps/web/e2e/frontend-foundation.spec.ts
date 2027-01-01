/** @module 책임: 공고 route가 공통 셸(테마·사이드바·에러 경계)과 계약 응답 전환을 계약대로 지키는지 검사한다. 화면 전용 표시 규칙은 auction-detail.spec.ts가 맡는다. */
import { expect, test } from '@playwright/test';

const SUCCESS_AUCTION_ID = '9007199254740993';
const FAILURE_AUCTION_ID = '9007199254740994';
const MISSING_AUCTION_ID = '9007199254740996';
const REDUCED_MOTION_AUCTION_ID = '9007199254741000';
// 이 spec의 첫 테스트만 여는 ID다. `SUCCESS_AUCTION_ID`는 다른 spec도 열어 web의 `use cache`가 데워지면
// 응답이 지연 없이 와 skeleton이 첫 조회 전에 사라졌다(main 회차 35045806415, EAT-239). fixture는 이 ID에
// 1.5초 지연을 준다.
const SHELL_AUCTION_ID = '9007199254740997';
/** 읽는 동안의 판이다. 읽은 뒤와 같은 자리에 칸 뼈대가 선다. */
const LOADING_BOARD = '[data-slot="expand-board"][aria-busy="true"]';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 메뉴를 누른 뒤에 컴파일하면 느린 러너에서 주소가 5초 안에 바뀌지 않아(#1409) 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/home')).toBeOK();
});

test('공고 화면은 공통 셸과 화면 전용 skeleton 뒤 계약 응답을 표시한다', async ({ page }) => {
  await page.goto(`/auctions/${SHELL_AUCTION_ID}`, { waitUntil: 'commit' });
  await expect(page.locator(LOADING_BOARD)).toBeVisible();
  await expect(page.getByRole('heading', { name: '창원 남산초등학교', level: 1 })).toBeVisible();
  await expect(page.getByText('1,234,567,890.50원')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  await expect(page.locator('main')).toHaveCount(1);
});

// OS가 움직임 줄이기를 켜도 화면은 같은 움직임을 보인다(사장님 결정 2026-12-12, #863).
test('움직임 줄이기 환경에서도 loading skeleton은 깜빡인다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // web 서버는 조회 예산(3초)이 끝나면 뼈대를 오류 화면으로 바꾸게 한다. 바꾸는 일은 받은 script가 하므로 막아, 느린 러너에서도 뼈대가 남게 한다.
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script' ? route.abort() : route.fallback()
  );
  await page.goto(`/auctions/${REDUCED_MOTION_AUCTION_ID}`, { waitUntil: 'commit' });

  // 맨 위 칸의 첫 뼈대는 다른 칸이 열려 비켰을 때만 보인다.
  const skeleton = page
    .locator(LOADING_BOARD)
    .locator('[data-slot="skeleton"]')
    .filter({ visible: true })
    .first();
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveCSS('animation-name', 'pulse');
});

test('유효하지 않거나 존재하지 않는 공고 ID는 같은 셸 안에서 찾을 수 없음으로 표시한다', async ({
  page
}) => {
  for (const auctionId of ['01', MISSING_AUCTION_ID]) {
    await page.goto(`/auctions/${auctionId}`);
    await expect(page.getByRole('heading', { name: '찾는 화면이 없어요' })).toBeVisible();
    await expect(page.getByRole('link', { name: '결과로 가기' })).toBeVisible();
    // 404 Problem이 `use cache` 경계를 예외로 넘으면 class 정체성을 잃어 error 경계로 샌다(EAT-97).
    await expect(page.getByText('공고를 불러오지 못했어요')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  }
});

test('없는 주소는 상태 그림과 함께 찾는 화면이 없어요를 보이고, 들어온 뒤에 움직이는 그림을 불러온다', async ({
  page
}) => {
  await page.goto('/없는-화면');
  await expect(page.getByRole('heading', { name: '찾는 화면이 없어요', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: '뒤로' })).toBeVisible();
  await expect(page.getByRole('link', { name: '결과로 가기' })).toHaveAttribute('href', '/today');
  const art = page.locator('[data-slot="state-art"]');
  await expect(art).toHaveAttribute('alt', '');
  await expect(art).toHaveAttribute('data-playing', 'true');
  await expect(art).toHaveAttribute('src', /not-found\.webp/);
});

test('움직임 줄이기 환경에서도 상태 그림은 움직이는 그림으로 바뀐다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/없는-화면');
  const art = page.locator('[data-slot="state-art"]');
  await expect(art).toHaveAttribute('data-playing', 'true');
  await expect(art).toHaveAttribute('src', /not-found\.webp/);
});

test('canonical 공고 화면의 header에는 legacy 지역 칩과 전역 설정 control이 없다', async ({
  page
}) => {
  await page.goto(`/auctions/${SUCCESS_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: '창원 남산초등학교', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  await expect(page.getByLabel('보는 지역')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '전역 설정' })).toHaveCount(0);
  await expect(page.getByText(/^(계정|게스트)$/)).toHaveCount(0);
});

test('503은 404로 바꾸지 않고 안전한 재시도 경계에 전달한다', async ({ page }) => {
  await page.goto(`/auctions/${FAILURE_AUCTION_ID}`);

  await expect(
    page.getByRole('alert').filter({ hasText: '공고를 불러오지 못했어요' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  await expect(page.getByText('의존성 내부 상세')).toHaveCount(0);
});

test('색 테마는 하나라 옛 테마 cookie가 남아 있어도 같은 주 색으로 그린다', async ({
  page,
  baseURL
}) => {
  await page.context().addCookies([{ name: 'active_theme', value: 'claude', url: baseURL! }]);

  const html = await (await page.request.get(`/auctions/${SUCCESS_AUCTION_ID}`)).text();
  expect(html).not.toContain('data-theme=');

  await page.goto(`/auctions/${SUCCESS_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: '창원 남산초등학교', level: 1 })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  // 주 색은 토큰 정본의 파랑(#1f6fe5, 흰 글자 4.70:1 — #304)이다. 계산값은 rgb로 돌아온다.
  const primary = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--primary)';
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(primary).toBe('rgb(31, 111, 229)');
  await expect(page.getByLabel('색상 테마')).toHaveCount(0);
});

test('위 머리는 메뉴 셋과 계정 자리를 두고 옛 메뉴는 없다(#305)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/auctions/${SUCCESS_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: '창원 남산초등학교', level: 1 })).toBeVisible();

  const menu = page.getByRole('navigation', { name: '주 메뉴' });
  await expect(menu.getByRole('link')).toHaveText(['홈', '결과', '넣을 공고']);
  for (const old of [
    '오늘',
    '복기',
    '하한선 자리',
    '시장 자리',
    '내 사업자',
    '성적',
    '심화 분석'
  ]) {
    await expect(page.getByRole('link', { name: old, exact: true })).toHaveCount(0);
  }
  await expect(page.getByRole('button', { name: '계정 메뉴' })).toBeVisible();
  // 머리 높이는 토스증권 위 머리 실측과 같은 52px(아래 선 없음)이다(#914, #971).
  const header = page.locator('[data-slot="workspace-header"]');
  await expect.poll(async () => (await header.boundingBox())?.height).toBe(52);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1366);
});

test('휴대폰과 1024에서도 메뉴 이름이 잘리거나 두 줄이 되지 않는다(#1403)', async ({ page }) => {
  await page.goto('/results');
  const row = page.locator('[data-slot="workspace-menu-row"]');
  for (const width of [360, 390, 639, 640, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row.getByRole('link')).toHaveCount(3);
    const measured = await row.evaluate((element) => ({
      hidden: element.scrollWidth - element.clientWidth,
      heights: [...new Set([...element.querySelectorAll('a')].map((link) => link.offsetHeight))],
      page: document.documentElement.scrollWidth - window.innerWidth
    }));
    expect([width, measured.hidden, measured.heights]).toEqual([width, 0, [36]]);
    expect(measured.page, `${width}에서 화면이 옆으로 넘친 폭`).toBeLessThanOrEqual(0);
  }
});

test('결과·넣을 공고·공고 상세에서 메뉴 홈을 누르면 홈이 열리고 홈이 지금 화면으로 켜진다(#1403)', async ({
  page
}) => {
  const home = page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '홈' });
  for (const from of ['/results', '/work', `/auctions/${SUCCESS_AUCTION_ID}`]) {
    await page.goto(from);
    await expect(home).not.toHaveAttribute('aria-current', /.+/);
    await home.click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(home).toHaveAttribute('aria-current', 'page');
  }
});

test('메뉴의 지금 화면 표시는 aria-current="page"로 달리고 바탕색이 바뀐다(#305)', async ({
  page
}) => {
  await page.goto('/results');
  const menu = page.getByRole('navigation', { name: '주 메뉴' });
  const current = menu.getByRole('link', { name: '결과' });
  await expect(current).toHaveAttribute('aria-current', 'page');
  await expect(menu.getByRole('link', { name: '홈' })).not.toHaveAttribute('aria-current', /.+/);
  // Tailwind `aria-current:` 단축은 page 값에 규칙이 없다. 실제로 칠해졌는지 계산값으로 본다.
  const [currentBg, otherBg] = await Promise.all([
    current.evaluate((element) => getComputedStyle(element).backgroundColor),
    menu
      .getByRole('link', { name: '홈' })
      .evaluate((element) => getComputedStyle(element).backgroundColor)
  ]);
  expect(currentBg).not.toBe(otherBg);
});

test('글꼴은 저장소의 Pretendard 파일로 그린다(#305)', async ({ page }) => {
  await page.goto(`/auctions/${SUCCESS_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: '창원 남산초등학교', level: 1 })).toBeVisible();
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    const family = getComputedStyle(document.body).fontFamily.split(',')[0]?.trim() ?? '';
    return {
      check: document.fonts.check(`17px ${family}`),
      faces: [...document.fonts].filter((face) => face.status === 'loaded').length,
      external: [...document.styleSheets].some(
        (sheet) => sheet.href?.includes('cdn.jsdelivr.net') ?? false
      )
    };
  });
  expect(loaded).toEqual({ check: true, faces: expect.any(Number), external: false });
  expect(loaded.faces).toBeGreaterThan(0);
});

test('탭 제목은 화면 이름 뒤에 사이트 이름을 붙이고 화면을 옮기면 새 제목으로 바뀌며 화면마다 제목과 canonical은 하나다(#569)', async ({
  page
}) => {
  await page.goto('/terms');
  await expect(page).toHaveTitle('이용약관 | eatbid');
  await page.getByRole('contentinfo').getByRole('link', { name: '개인정보처리방침' }).click();
  await expect(page).toHaveTitle('개인정보처리방침 | eatbid');
  // 화면을 옮긴 뒤 head에 앞 화면의 title·canonical 마디가 남는지는 Next·React가 정하고 CI에서 남기도 한다. 우리가
  // 정하는 메타데이터는 그 화면을 새로 열어 본다.
  await page.goto('/privacy');
  await expect(page.locator('title:not(svg title)')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://eatbid.net/privacy'
  );
  // 공개 화면은 공유 카드를 새로 지어 루트 그림을 물려받지 못하므로, 그림 주소를 직접 단다.
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /^https:\/\/eatbid\.net\/opengraph-image/
  );
});

test('업무 화면도 저마다 탭 제목을 내고 루트의 공유 그림은 그대로 물려받는다(#569)', async ({
  page
}) => {
  await page.goto(`/auctions/${SUCCESS_AUCTION_ID}`);
  await expect(page).toHaveTitle('공고 | eatbid');
  // 업무 화면은 제목만 내므로 루트의 공유 그림이 그대로 남는다.
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /\/opengraph-image/
  );
});
