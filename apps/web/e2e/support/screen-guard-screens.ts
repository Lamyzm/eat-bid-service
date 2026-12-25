/**
 * @module 책임: 화면 결함 막기 e2e(#1166)가 도는 핵심 화면 목록과 "다 떴다"의 판정을 소유한다. 화면을 다시 지어도 주소가 같으면
 * 같은 검사가 걸린다 — 판정은 화면 안의 특정 글이 아니라 뼈대(`data-slot=skeleton`)가 사라지고 네트워크가 멎은 것으로 본다.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { ACCOUNT_SESSION_COOKIE_PREFIX } from './account/account';
import { FIXTURE_FIRM_ID } from './firm-fixture';
import { HOME_SESSION_COOKIE_PREFIX } from './home/account';
import { FIXTURE_SCHOOL_ID } from './organization-ledger-fixture';
import { signedInStorageState } from './session-fixture';
import { WORK_SESSION_COOKIE_PREFIX } from './work/account';

const SUCCESS_AUCTION_ID = '9007199254740993';

export type GuardScreen = { readonly name: string; readonly path: string };

/** 사장님이 매일 여는 화면 순서다. 새 화면을 지으면 여기에 한 줄을 더한다. */
export const GUARD_SCREENS: readonly GuardScreen[] = [
  { name: '넣을 공고', path: '/work' },
  { name: '결과', path: '/results' },
  { name: '결과 다른 공고', path: '/results/others' },
  { name: '전국 개찰', path: '/openings' },
  { name: '공고 상세', path: `/auctions/${SUCCESS_AUCTION_ID}` },
  { name: '학교', path: `/organizations/${FIXTURE_SCHOOL_ID}` },
  { name: '업체', path: `/firms/${FIXTURE_FIRM_ID}` },
  { name: '심화 분석', path: '/analysis' },
  { name: '심화 분석 전국', path: '/analysis/national' },
  { name: '성적', path: '/review' },
  { name: '홈', path: '/home' },
  { name: '내 계정', path: '/account' }
];

/** 위 메뉴의 이름과 주소다. 화면을 옮겨 갈 때의 흔들림은 이 메뉴를 눌러 잰다. */
export const MAIN_MENU: readonly { readonly label: string; readonly path: RegExp }[] = [
  { label: '넣을 공고', path: /\/work$/ },
  { label: '결과', path: /\/results$/ },
  { label: '홈', path: /\/home$/ }
];

/** 펼침판 화면의 자료는 공고 하나하나를 지어낸 그 화면 전용 계정(사업장 10곳)만 가지고 있다. */
const BOARD_ACCOUNTS: Readonly<Record<string, string>> = {
  '/home': `${HOME_SESSION_COOKIE_PREFIX}10`,
  // 결과의 숫자도 홈 전용 계정의 공고에서 센다.
  '/results': `${HOME_SESSION_COOKIE_PREFIX}10`,
  '/openings': `${HOME_SESSION_COOKIE_PREFIX}10`,
  '/work': `${WORK_SESSION_COOKIE_PREFIX}10`,
  '/account': `${ACCOUNT_SESSION_COOKIE_PREFIX}10`
};

/** 화면을 연다. 펼침판 화면을 열 때만 계정을 바꾼다. */
export async function openGuardScreen(page: Page, path: string): Promise<void> {
  const account = BOARD_ACCOUNTS[path];
  if (account !== undefined) {
    const host = new URL(String(test.info().project.use.baseURL)).hostname;
    const { cookies } = signedInStorageState(host, account);
    await page.context().addCookies(cookies);
  }
  await page.goto(path);
  await waitForScreenSettled(page);
}

/** 뼈대가 다 걷히고 네트워크가 멎을 때까지 기다린다. 화면 안 칸의 뼈대(다시 읽기)는 짧게 지나가므로 함께 기다린다. */
export async function waitForScreenSettled(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#main-content [data-slot="skeleton"]:visible')).toHaveCount(0, {
    timeout: 15_000
  });
  await page.waitForLoadState('networkidle');
}

/**
 * 프로덕션 build는 `/api` rewrite를 만들지 않는다(운영은 ingress가 Nest로 보낸다 — `config/api-rewrites.ts`). 브라우저가 부르는
 * `/api/**`를 config의 API origin(fixture 서버 또는 실제 Nest)으로 넘겨 운영과 같은 길을 흉내 낸다. 쿠키·본문은 그대로 실린다.
 */
export async function forwardApi(context: BrowserContext, apiOrigin: string): Promise<void> {
  await context.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${apiOrigin}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
}
