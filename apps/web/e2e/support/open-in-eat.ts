/**
 * @module 책임: `eaT에서 열기`(#1438) 시험의 무대를 차린다. 크롬이 웹 페이지에 주는 확장 통로를 흉내 내고, eaT와 크롬 웹 스토어로 나가는 요청을 막아 빈 화면으로 답하고,
 * 단추가 있는 네 자리를 연다. 실제 확장이 실제 eaT를 여는 것은 확장 시험(`apps/extension/e2e/open-notice.spec.ts`)이 본다.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import { header, NOTICE, openNotice } from './auction-board/board-page';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';
import { card, openWork } from './work/work-page';

export const buttonIn = (place: Locator) => place.locator('[data-slot="open-in-eat"]');
export const bubble = (page: Page) => page.locator('[data-slot="open-bubble"]');

interface FakeExtension {
  /** 공고를 열어 달라는 말에 줄 답이다. `null`이면 답하지 않고 기다리게 한다. */
  readonly open?: { readonly ok: boolean; readonly reason?: string } | null;
}

/** 이 페이지의 크롬에 확장을 싣는다. 확장이 들은 말은 `heardBy`로 읽는다. */
function plant({ open = { ok: true } }: FakeExtension) {
  const heard: unknown[] = [];
  const runtime = {
    sendMessage(_id: string, message: { type: string }, done: (reply: unknown) => void) {
      heard.push(message);
      if (message.type === 'eatbid:presence')
        setTimeout(() => done({ version: '9.9.9', can: ['open-notice'] }), 0);
      else if (open !== null) setTimeout(() => done(open), 0);
    }
  };
  Object.assign(window, { chrome: { runtime }, heardByExtension: heard });
}

/** 화면을 열기 전부터 확장이 있다. */
export const withExtension = (page: Page, extension: FakeExtension = {}) =>
  page.addInitScript(plant, extension);

/** 화면을 연 채로 확장을 추가하고 이 창으로 돌아온다. */
export async function addExtension(page: Page, extension: FakeExtension = {}): Promise<void> {
  await page.evaluate(plant, extension);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

export const heardBy = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { heardByExtension?: { type: string }[] }).heardByExtension ?? []
  );

/** 이 계정이 확장으로 eaT에 연결한 적이 있다고 답한다. */
export const connectedBefore = (page: Page) =>
  page.route('**/api/v1/me/readiness', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { businesses: { firstEatObservedAt: string | null }[] };
    for (const business of body.businesses) business.firstEatObservedAt = '2026-12-01T00:00:00Z';
    await route.fulfill({ response, json: body });
  });

/** 바깥으로 나가지 않게 막고 클립보드를 쓸 수 있게 한다. */
export async function stayInside(page: Page): Promise<void> {
  const context = page.context();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const outside of ['https://ns.eat.co.kr/**', 'https://chromewebstore.google.com/**'])
    await context.route(outside, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>바깥</title>' })
    );
}

export const clipboardOf = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** 단추가 있는 네 자리다. 확장으로 연결한 적 없는 계정으로 연다. */
export const PLACES = {
  '넣을 공고 칸': async (page: Page) => {
    await openWork(page);
    return buttonIn(card(page));
  },
  '공고 상세 머리': async (page: Page) => {
    await openNotice(page, NOTICE.upcoming, { account: '10-unlinked' });
    return buttonIn(header(page));
  },
  '운영자 목록 줄': async (page: Page) => {
    await page.context().addCookies([
      {
        name: SESSION_COOKIE_NAME,
        value: `${OWNER_SESSION_COOKIE_PREFIX}2`,
        domain: '127.0.0.1',
        path: '/'
      }
    ]);
    await page.goto('/work?firm=7701');
    const button = buttonIn(page.locator('#main-content')).first();
    await expect(button).toBeVisible();
    return button;
  },
  '부품 미리 보기': async (page: Page) => {
    await page.goto('/preview/parts/business-picker');
    const button = buttonIn(page.locator('#main-content')).first();
    await expect(button).toBeVisible();
    return button;
  }
} as const satisfies Readonly<Record<string, (page: Page) => Promise<Locator>>>;
