/** @module 책임: 게이트 대상 읽기가 `use cache`를 버린 뒤 매 열람이 push 없이 Nest를 다시 부르는 것과,
 * `/internal/cache/revalidate`의 인증·검증이 여전히 유효한 것을 프로덕션 build에서 증명한다. dev 모드의 렌더
 * 횟수는 배포와 다르므로 이 스위트는 `next build && next start`로만 돈다(playwright.cache.config.ts).
 *
 * EAT-165 이전에는 상세의 읽기가 `use cache`로 감싸여 있어 같은 build 재열람이 Nest를 다시 부르지 않았고,
 * 무효화 push가 있어야 새 계보를 읽었다. 게이트 대상 읽기가 `use cache`를 버리고 `privateServerRequest`로
 * 세션 쿠키를 전달하도록 바뀐 뒤(ADR 0032 §14)로는 매 열람이 실제로 Nest를 다시 부르므로 staleness 자체가
 * 없다. 공고 상세가 개찰 전·뒤 화면으로 바뀐 뒤(#932)에는 개찰 뒤 화면의 공고·명단 읽기가 같은 성질을
 * 지키는지 본다. */
import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

import { CACHE_REVALIDATE_TOKEN, FIXTURE_ORIGIN } from '../playwright.cache.config';
import { COUNTS_PATH, RESET_PATH, type ObservedRoute } from './support/cache-observability';

// 어제 개찰해 명단까지 들어온 공고다. 개찰 전 공고는 명단을 읽지 않는다.
const AUCTION_ID = '9001';
const DETAIL_URL = `/auctions/${AUCTION_ID}`;
// 열람이 끝났는지는 화면 문구가 아니라 자리로 기다린다. 첫 칸은 서버가 공고와 명단을 읽었을 때만 있는 자리다.
const ROSTER_PANEL = '#main-content [data-tile="roster"]';
const REVALIDATE_URL = '/internal/cache/revalidate';

type Counts = Record<ObservedRoute, number>;

async function counts(request: APIRequestContext): Promise<Counts> {
  const response = await request.get(`${FIXTURE_ORIGIN}${COUNTS_PATH}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as Counts;
}

async function openDetail(page: Page): Promise<void> {
  await page.goto(DETAIL_URL);
  await expect(page.locator(ROSTER_PANEL).first()).toBeVisible();
}

async function reopenDetail(page: Page): Promise<void> {
  await page.reload();
  await expect(page.locator(ROSTER_PANEL).first()).toBeVisible();
}

test.describe('결정 화면 읽기와 무효화 endpoint', () => {
  test('재열람마다 Nest를 다시 불러 push 없이 지금 값을 읽는다', async ({ page, request }) => {
    test.setTimeout(120_000);
    expect((await request.get(`${FIXTURE_ORIGIN}${RESET_PATH}`)).status()).toBe(204);

    await openDetail(page);
    const first = await counts(request);
    expect(first.auction).toBeGreaterThan(0);
    expect(first.roster).toBeGreaterThan(0);

    // 두 읽기 모두 `use cache`가 없으므로 재열람은 항상 Nest를 다시 부른다. 그 증가 자체가 정상이다.
    await reopenDetail(page);
    const second = await counts(request);
    expect(second.auction).toBeGreaterThan(first.auction);
    expect(second.roster).toBeGreaterThan(first.roster);

    // dataplane push 계약 자체는 그대로다. 이 읽기들에는 지울 캐시가 없지만(ADR 0032 §14) 유효한
    // 토큰의 호출은 여전히 204여야 다른 `use cache` 자원이 생겼을 때도 이 경로가 살아 있다.
    const revalidated = await request.post(REVALIDATE_URL, {
      headers: { authorization: `Bearer ${CACHE_REVALIDATE_TOKEN}` },
      data: { marts: ['org_round_summary', 'win_rate_distribution_monthly'], allAuctions: true }
    });
    expect(revalidated.status()).toBe(204);

    console.log(`[cache-e2e] first=${JSON.stringify(first)} second=${JSON.stringify(second)}`);
  });

  test('토큰이 없거나 틀린 무효화 요청은 401이다', async ({ request }) => {
    const body = { data: { allAuctions: true } };
    expect((await request.post(REVALIDATE_URL, body)).status()).toBe(401);
    expect(
      (
        await request.post(REVALIDATE_URL, {
          ...body,
          headers: { authorization: 'Bearer wrong-token' }
        })
      ).status()
    ).toBe(401);
  });

  test('범위가 비어 있는 무효화 요청은 400이다', async ({ request }) => {
    const response = await request.post(REVALIDATE_URL, {
      headers: { authorization: `Bearer ${CACHE_REVALIDATE_TOKEN}` },
      data: {}
    });

    expect(response.status()).toBe(400);
  });
});
