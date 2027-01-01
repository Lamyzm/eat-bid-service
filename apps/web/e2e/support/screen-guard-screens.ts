/**
 * @module 책임: 화면 결함 막기 e2e(#1166)가 도는 핵심 화면 목록과 "다 떴다"의 판정을 소유한다. 화면을 다시 지어도 주소가 같으면
 * 같은 검사가 걸린다 — 판정은 화면 안의 특정 글이 아니라 뼈대(`data-slot=skeleton`)가 사라지고 네트워크가 멎은 것으로 본다.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { ACCOUNT_SESSION_COOKIE_PREFIX } from './account/account';
import { NOTICE } from './auction-board/board-page';
import { FIXTURE_FIRM_ID } from './firm-fixture';
import { HOME_SESSION_COOKIE_PREFIX } from './home/account';
import { FIXTURE_SCHOOL_ID } from './organization-ledger-fixture';
import { signedInStorageState } from './session-fixture';
import { WORK_SESSION_COOKIE_PREFIX } from './work/account';
import { fetchRoute } from './fetch-route';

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
  [`/auctions/${NOTICE.opened}`]: `${HOME_SESSION_COOKIE_PREFIX}10`,
  [`/auctions/${NOTICE.upcoming}`]: `${HOME_SESSION_COOKIE_PREFIX}10`,
  // 결과의 숫자도 홈 전용 계정의 공고에서 센다.
  '/results': `${HOME_SESSION_COOKIE_PREFIX}10`,
  '/openings': `${HOME_SESSION_COOKIE_PREFIX}10`,
  '/work': `${WORK_SESSION_COOKIE_PREFIX}10`,
  '/account': `${ACCOUNT_SESSION_COOKIE_PREFIX}10`
};

/** 펼침판 화면을 열 때만 계정을 바꾼다. */
async function signInFor(page: Page, path: string): Promise<void> {
  const account = BOARD_ACCOUNTS[path.split('?')[0]!];
  if (account === undefined) return;
  const host = new URL(String(test.info().project.use.baseURL)).hostname;
  await page.context().addCookies(signedInStorageState(host, account).cookies);
}

/** 화면을 연다. */
export async function openGuardScreen(page: Page, path: string): Promise<void> {
  await signInFor(page, path);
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

/** 화면을 이미 그린 뒤에 도착할 만큼이다. */
const LATE_MILLISECONDS = 500;

/**
 * 서버가 보낸 HTML에 없는 CSS를 늦게 보낸다. 이런 CSS는 화면을 그린 뒤에 도착하면 자리를 밀지만, 먼저 도착하는 날에는 밀지 않아 시험이 놓친다. 늘 늦게
 * 보내면 실행마다 같은 결과가 나온다.
 */
export async function delayLateStyles(page: Page, path: string): Promise<void> {
  await signInFor(page, path);
  const response = await page.request.get(path);
  // 오류 화면의 HTML과 견주면 홈의 CSS까지 모두 늦게 보낸다.
  expect(response.ok(), `${path}의 HTML을 받지 못했습니다`).toBe(true);
  const html = await response.text();
  await page.route(/\.css(\?|$)/, async (route) => {
    if (!html.includes(new URL(route.request().url()).pathname))
      await new Promise((resolve) => setTimeout(resolve, LATE_MILLISECONDS));
    await route.continue();
  });
}

type TileDelayWindow = {
  $RC?: (place: string, content: string) => void;
  eatbidDelayedTiles?: number;
  eatbidTilesShown?: () => void;
};

/**
 * 옆으로 비킨 칸을 모두 뼈대부터 보이고, 내용은 늦게 보인다. 뼈대와 내용의 높이가 다르면 그때 칸 제목이 밀린다. 화면을 열기 전에 부른다.
 *
 * React는 HTML이 크면 뒤쪽 칸을 뼈대로 먼저 보내고 내용을 이어 보내, `$RC`를 불러 갈아 끼운다. 어느 칸을 나눌지는 그때의 크기와 순서로 정한다(시계를 펼친
 * 주소에서는 나머지 네 칸을 한 번에 보낸다). 거기에 기대면 자료나 칸의 구성이 바뀔 때 시험이 아무것도 보지 못하므로, 한 번에 온 칸은 나눠 보냈을 때와 같은 DOM으로
 * 바꿔 늦춘다.
 *
 * 화면의 JS는 내용이 다 들어온 뒤에 보낸다. 먼저 돌면 React가 뼈대로 남은 칸을 제 손으로 그려, 뼈대가 한 번도 그려지지 않는 때가 있다.
 */
export async function delayTileContents(page: Page): Promise<void> {
  let release = () => {};
  const shown = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.exposeFunction('eatbidTilesShown', release);
  await page.route(/\.js(\?|$)/, async (route) => {
    await shown;
    await route.continue();
  });
  await page.addInitScript((late) => {
    const target = window as unknown as TileDelayWindow;
    // 칸의 `Suspense`만 담는 틀이다(`SectionBoundary`). 첫 자식과 끝 자식이 React가 적은 경계 표지다.
    const frame = '[data-slot="tile-face"] > [data-slot="section-boundary"]';
    let reveal: TileDelayWindow['$RC'];
    const arrivals: Promise<void>[] = [];

    const until = (isReady: () => boolean) =>
      new Promise<void>((resolve) => {
        const look = () => (isReady() ? resolve() : requestAnimationFrame(look));
        requestAnimationFrame(look);
      });

    const revealLate = async (skeleton: Element, content: string) => {
      // 첫 그림이 늦는 기계에서도 뼈대를 먼저 그리도록, 뼈대가 화면에 놓인 다음 그림부터 센다.
      await until(() => skeleton.closest('[hidden]') === null);
      await new Promise((resolve) => setTimeout(resolve, late));
      reveal?.(skeleton.id, content);
      await until(() => !skeleton.isConnected);
    };

    /** React가 한 번에 보낸 칸을 뼈대와 뒤에 온 내용으로 나눈다. */
    const splitTiles = (content: string) => {
      for (const arrived of document.getElementById(content)?.querySelectorAll(frame) ?? []) {
        const opening = arrived.firstChild;
        // `$`는 내용까지 온 경계, `$?`는 React가 이미 뼈대로 나눈 경계다.
        if (!(opening instanceof Comment) || opening.data !== '$') continue;
        const tile = arrived.closest('[data-tile]')?.getAttribute('data-tile');
        // 화면을 읽는 동안의 뼈대는 칸이 React에 준 뼈대와 같은 부품이다.
        const skeleton = document.querySelector(`#main-content [data-tile="${tile}"] ${frame}`);
        if (skeleton === null) continue;
        const held = document.createElement('div');
        held.id = `late-content-${tile}`;
        held.hidden = true;
        held.append(...[...arrived.childNodes].slice(1, -1));
        document.body.append(held);
        const place = document.createElement('template');
        place.id = `late-place-${tile}`;
        opening.data = '$?';
        opening.after(place, ...skeleton.cloneNode(true).childNodes);
        arrivals.push(revealLate(place, held.id));
      }
    };

    const revealInOrder: TileDelayWindow['$RC'] = (place, content) => {
      const skeleton = document.getElementById(place);
      if (skeleton?.closest('[data-slot="tile-face"]') != null) {
        arrivals.push(revealLate(skeleton, content));
        return;
      }
      splitTiles(content);
      reveal?.(place, content);
    };
    Object.defineProperty(target, '$RC', {
      get: () => (reveal === undefined ? undefined : revealInOrder),
      set: (next: TileDelayWindow['$RC']) => {
        reveal = next;
      }
    });
    // HTML을 다 읽었으면 더 올 칸이 없다.
    document.addEventListener('DOMContentLoaded', async () => {
      target.eatbidDelayedTiles = arrivals.length;
      await Promise.all(arrivals);
      target.eatbidTilesShown?.();
    });
  }, LATE_MILLISECONDS);
}

/** 늦게 보인 칸의 수다. 옆으로 비킨 칸의 수보다 적으면 React의 표지나 칸의 틀이 바뀌어, 시험이 그 칸을 늦추지 못했다. */
export async function countDelayedTiles(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as TileDelayWindow).eatbidDelayedTiles ?? 0);
}

/**
 * 프로덕션 build는 `/api` rewrite를 만들지 않는다(운영은 ingress가 Nest로 보낸다 — `config/api-rewrites.ts`). 브라우저가 부르는
 * `/api/**`를 config의 API origin(fixture 서버 또는 실제 Nest)으로 넘겨 운영과 같은 길을 흉내 낸다. 쿠키·본문은 그대로 실린다.
 */
export async function forwardApi(context: BrowserContext, apiOrigin: string): Promise<void> {
  await context.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const response = await fetchRoute(route, { url: `${apiOrigin}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
}
