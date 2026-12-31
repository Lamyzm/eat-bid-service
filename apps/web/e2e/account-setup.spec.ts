/**
 * @module 책임: 실제 migration DB·실제 Nest 조립 위에서 로그인 계정의 사업자 설정이 계정별로 격리되고
 * 서버에서 복원되며 위조·로그아웃 세션을 거부하는지 브라우저로 검사한다.
 *
 * 세션 쿠키는 harness가 실제 provider adapter로 만들어 child 환경으로만 넘긴다. 이 스위트는 공개
 * fake-login endpoint도 토큰 파일도 만들지 않으며, 실제 Google 왕복은 여기서 증명하지 않는다.
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { meV1Operations } from '@eatbid/contracts/api/v1/me';

import { hydrated } from './support/hydrated';

const WEB_ORIGIN = `http://127.0.0.1:${process.env.EATBID_AUTH_E2E_WEB_PORT ?? '3147'}`;
/** 이 스위트는 공고 화면을 열지 않는다. 복귀 경로가 보존되는지만 URL과 링크로 확인한다. */
const AUCTION_PATH = '/auctions/5796468';
const ENCODED_AUCTION_PATH = encodeURIComponent(AUCTION_PATH);
const initializationPath = meV1Operations.initializeCurrentAccount.buildPath({ path: undefined });
const locationPath = (businessId: string) =>
  meV1Operations.setMyBusinessLocation.buildPath({ path: { businessId } });

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 환경 값이 필요합니다.`);
  return value;
}

const observedNumber = requiredEnvironment('EATBID_E2E_OBSERVED_BUSINESS_NUMBER');
const unobservedNumber = requiredEnvironment('EATBID_E2E_UNOBSERVED_BUSINESS_NUMBER');
/** 둘째 계정만 저장하는 번호다. 첫째 계정 화면과 로그아웃 뒤 화면에서 이 값이 보이면 격리가 깨진 것이다. */
const FIRST_PHONE = '010-0000-1234';
const SECOND_PHONE = '010-0000-5678';

/** `name=value` 한 쌍을 브라우저 context에 그대로 심는다. 파일로 떨어뜨리지 않는다. */
async function signedInContext(browser: Browser, cookie: string): Promise<BrowserContext> {
  const separator = cookie.indexOf('=');
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      secure: false,
      sameSite: 'Lax'
    }
  ]);
  return context;
}

async function initializeAccount(page: Page): Promise<void> {
  await page.goto('/account');
  const start = page.getByRole('button', { name: '시작하기' });
  await hydrated(start);
  await start.click();
  await expect(page.getByLabel('사업자등록번호')).toBeVisible();
}

async function registerBusiness(page: Page, businessNumber: string): Promise<void> {
  // 화면이 준비되기 전에 적은 글자는 React가 붙으면서 지워진다.
  await hydrated(page.getByLabel('사업자등록번호'));
  await page.getByLabel('사업자등록번호').fill(businessNumber);
  await page.getByRole('button', { name: '사업장 추가', exact: true }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: `${displayNumber(businessNumber)} 사업장을 등록했어요` })
      .first()
  ).toBeAttached();
}

function displayNumber(businessNumber: string): string {
  return `${businessNumber.slice(0, 3)}-${businessNumber.slice(3, 5)}-${businessNumber.slice(5)}`;
}

function businessRow(page: Page, businessNumber: string) {
  return page.getByRole('row').filter({ hasText: displayNumber(businessNumber) });
}

/** 연락받을 번호를 적고 저장했다는 글을 기다린다. */
async function savePhone(page: Page, phone: string): Promise<void> {
  await page.goto('/account?open=me');
  await hydrated(page.getByLabel('연락받을 번호'));
  await page.getByLabel('연락받을 번호').fill(phone);
  await page.getByRole('button', { name: /^번호 (적기|바꾸기)$/ }).click();
  await expect(page.getByText('저장했어요', { exact: true })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

/** 메뉴는 React가 붙은 뒤에만 열린다. 느린 러너에서 그 전에 누르면 메뉴가 열리지 않은 채 시험이 끝난다(#1585). */
async function openAccountMenu(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: '계정 메뉴' });
  await hydrated(menu);
  await menu.click();
}

test.describe('로그인 계정의 사업자 설정', () => {
  let firstContext: BrowserContext;
  let secondContext: BrowserContext;
  let firstPage: Page;
  let secondPage: Page;

  test.beforeAll(async ({ browser }) => {
    firstContext = await signedInContext(
      browser,
      requiredEnvironment('EATBID_E2E_SESSION_COOKIE_FIRST')
    );
    secondContext = await signedInContext(
      browser,
      requiredEnvironment('EATBID_E2E_SESSION_COOKIE_SECOND')
    );
    firstPage = await firstContext.newPage();
    secondPage = await secondContext.newPage();
  });

  test.afterAll(async () => {
    await firstContext.close();
    await secondContext.close();
  });

  test('미로그인 방문자는 어떤 업무 화면도 못 보고 로그인 화면으로 간다', async ({ browser }) => {
    const guest = await browser.newContext();
    const page = await guest.newPage();

    await page.goto('/account');
    await expect(page).toHaveURL(`${WEB_ORIGIN}/login?next=%2Faccount`);
    await expect(page.getByRole('button', { name: 'Google로 로그인' })).toBeEnabled();

    // 내 계정은 이제 업무 묶음이라 쿠키가 없으면 proxy가 먼저 로그인으로 돌린다(#317). 복귀 query가 실린 주소도 화면을 열지 않는다.
    await page.goto(`/account?next=${ENCODED_AUCTION_PATH}`);
    await expect(page).toHaveURL(new RegExp(`^${WEB_ORIGIN}/login\\?next=`));

    // 2026-09-10 사용자 결정 이후 공개 화면은 없다(ADR 0032 §12) — 오늘 화면도 로그인으로 보낸다.
    // 로그인한 사용자가 실제 Nest 위에서 공고 상세를 보는 검사는 옛 상세와 함께 지운 own-bid.spec.ts가
    // 맡았다(EAT-165). 새 상세 위의 같은 검사는 내 투찰 기록을 다시 붙이는 EAT-283이 되살린다.
    await page.goto('/results');
    await expect(page).toHaveURL(`${WEB_ORIGIN}/login?next=%2Fresults`);
    await guest.close();
  });

  test('초기화 실패는 세션을 지우지 않고 같은 버튼으로 다시 시도할 수 있다', async () => {
    await firstPage.route(`**${initializationPath}`, (route) => route.abort());
    await firstPage.goto('/account');
    const initialize = firstPage.getByRole('button', { name: '시작하기' });
    await initialize.click();
    await expect(firstPage.getByText('시작하지 못했어요')).toBeVisible();
    // 실패했다고 로그아웃시키지 않는다. 같은 화면에 같은 버튼이 남아 있어야 복구가 사용자 손에 있다.
    await expect(initialize).toBeEnabled();

    await firstPage.unroute(`**${initializationPath}`);
    await initialize.click();
    await expect(firstPage.getByLabel('사업자등록번호')).toBeVisible();
  });

  test('관측된 번호와 미관측 번호를 모두 저장하고 두 상태를 다른 문장으로 구분한다', async () => {
    await registerBusiness(firstPage, observedNumber);
    // 첫 등록은 접은 칸의 폼에서 한다. 그다음부터는 펼친 칸에서 추가한다.
    await firstPage.goto('/account?open=biz');
    await registerBusiness(firstPage, unobservedNumber);

    // 명단에서 찾은 사업장은 이름이 나오고, 못 찾은 사업장은 번호와 함께 확인 중이라고 말한다.
    await expect(businessRow(firstPage, observedNumber)).not.toContainText('확인 중');
    await expect(businessRow(firstPage, unobservedNumber)).toContainText('확인 중');
    await expect(firstPage.getByText('참여 기록 없음')).toHaveCount(0);
    await firstPage.screenshot({ path: 'test-results/auth/setup-registered.png', fullPage: true });
  });

  test('키보드만으로 번호를 입력하고 Enter로 등록을 제출한다', async () => {
    // 검증번호를 통과하는 또 다른 합성 번호다. 실제 납품업체의 번호를 쓰지 않는다.
    const another = '9000000035';
    await firstPage.getByLabel('사업자등록번호').focus();
    await firstPage.keyboard.type(another);
    await firstPage.keyboard.press('Enter');

    await expect(businessRow(firstPage, another)).toHaveCount(1);
    // 성공한 등록은 입력을 비워 같은 번호가 두 번 제출되지 않게 한다.
    await expect(firstPage.getByLabel('사업자등록번호')).toHaveValue('');
  });

  test('형식이 틀린 번호는 서버에 보내기 전에 화면이 이유를 말한다', async () => {
    await firstPage.getByLabel('사업자등록번호').fill('124-81-00997');
    await firstPage.getByRole('button', { name: '사업장 추가', exact: true }).click();

    await expect(firstPage.getByText('사업자등록번호를 다시 확인해 주세요')).toBeVisible();
    // 형식 실패는 서버에 가지 않는다. 등록 수가 늘지 않았음을 목록 길이로 확인한다.
    await expect(firstPage.locator('[data-slot="table"] tbody tr')).toHaveCount(3);
    await firstPage.getByLabel('사업자등록번호').fill('');
  });

  test('같은 번호를 두 번 등록하면 이미 등록됐다고 말한다', async () => {
    await firstPage.getByLabel('사업자등록번호').fill(observedNumber);
    await firstPage.getByRole('button', { name: '사업장 추가', exact: true }).click();

    await expect(firstPage.getByText('이미 등록된 사업장이에요.')).toBeVisible();
    await firstPage.getByLabel('사업자등록번호').fill('');
  });

  test('연락받을 번호를 저장하면 새로고침 뒤 서버에서 복원된다', async () => {
    await savePhone(firstPage, FIRST_PHONE);
    await firstPage.goto('/account?open=me');
    await expect(firstPage.getByLabel('연락받을 번호')).toHaveValue(FIRST_PHONE);
  });

  test('로그인만 끝난 계정도 보던 공고로 돌아갈 경로를 잃지 않는다', async () => {
    await secondPage.goto(`/login?next=${ENCODED_AUCTION_PATH}`);

    // 아직 시작하지 않은 계정은 로그인 화면에 머물지 않고 설정으로 가되 돌아갈 곳을 그대로 가져간다.
    await expect(secondPage).toHaveURL(`${WEB_ORIGIN}/account?next=${ENCODED_AUCTION_PATH}`);
    await expect(secondPage.getByRole('link', { name: '공고로 돌아가기' })).toHaveAttribute(
      'href',
      AUCTION_PATH
    );
  });

  test('다른 계정은 같은 번호를 등록할 수 있고 서로의 목록과 연락받을 번호를 보지 못한다', async () => {
    await initializeAccount(secondPage);
    await expect(
      secondPage.getByRole('list', { name: '준비 단계' }).getByRole('listitem').first()
    ).toHaveAttribute('aria-current', 'step');

    await registerBusiness(secondPage, observedNumber);
    await savePhone(secondPage, SECOND_PHONE);

    await firstPage.goto('/account?open=me');
    // 번호는 입력 값이라 글 검색으로는 없다는 사실을 증명하지 못한다. 값 자체로 확인한다.
    await expect(firstPage.getByLabel('연락받을 번호')).toHaveValue(FIRST_PHONE);
    await expect(secondPage.getByText(displayNumber(unobservedNumber))).toHaveCount(0);
  });

  test('남의 등록 id로 보낸 위치 변경은 서버가 거부한다', async () => {
    const businesses = await firstPage.evaluate(
      async (path) => {
        const response = await fetch(path, { headers: { accept: 'application/json' } });
        return (await response.json()) as { businesses: { businessId: string }[] };
      },
      meV1Operations.listMyBusinesses.buildPath({ path: undefined })
    );
    const foreignId = businesses.businesses[0]?.businessId;
    expect(foreignId).toBeDefined();

    const forged = await secondContext.request.put(`${WEB_ORIGIN}${locationPath(foreignId!)}`, {
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      data: { addressText: '남의 사업장' }
    });

    expect(forged.status()).toBe(403);
  });

  test('로그아웃하면 개인 자료가 사라지고 그 세션 쿠키는 다시 쓸 수 없다', async ({ browser }) => {
    const reusedCookie = requiredEnvironment('EATBID_E2E_SESSION_COOKIE_SECOND');
    // 사라졌다는 확인이 뜻을 가지려면 로그아웃 전에 실제로 보이던 값이어야 한다.
    await secondPage.goto('/account?open=me');
    await expect(secondPage.getByLabel('연락받을 번호')).toHaveValue(SECOND_PHONE);

    await openAccountMenu(secondPage);
    await secondPage.getByRole('menuitem', { name: '로그아웃' }).click();
    // 로그인 화면에는 계정 메뉴가 없다. 넘어가기 전에 잠깐 바뀌는 메뉴의 글이 아니라 도착한 화면을 본다.
    await expect(secondPage).toHaveURL(new RegExp(`^${WEB_ORIGIN}/login\\?next=%2Faccount`));
    await expect(secondPage.getByRole('button', { name: 'Google로 로그인' })).toBeEnabled();
    // 다섯 칸이 통째로 사라져야 하고 번호 입력도 남지 않아야 한다.
    await expect(secondPage.locator('[data-tile]')).toHaveCount(0);
    await expect(secondPage.getByLabel('연락받을 번호')).toHaveCount(0);

    const replay = await signedInContext(browser, reusedCookie);
    const page = await replay.newPage();
    await page.goto('/account');
    await expect(page).toHaveURL(`${WEB_ORIGIN}/login?next=%2Faccount`);
    await replay.close();
  });

  test('이용권이 없는 계정도 결과가 열리고 계정 메뉴의 사업장은 내 계정으로 간다', async () => {
    // 이 스위트의 계정은 이용권이 없다. 2026-12-19 사장님 결정(A안, #1157)으로 업무 화면이 모두 열린다 — 앞으로 넣을 값만 가린다.
    await firstPage.goto('/results');
    await expect(firstPage).toHaveURL(new RegExp(`^${WEB_ORIGIN}/results(\\?|$)`));
    await openAccountMenu(firstPage);
    await firstPage.getByRole('menuitem', { name: '사업장' }).click();
    await expect(firstPage).toHaveURL(new RegExp(`^${WEB_ORIGIN}/account(\\?|$)`));
  });
});
