/**
 * @module 책임: 로그인한 채 화면을 쓰던 중 세션이 끝나 API가 401을 돌려주면, 말없이 다른 화면으로 가지 않고 같은 주소에서 화면 전체가
 * `page.sign-in`(로그인이 필요해요 · Google로 로그인)으로 바뀌는지 검사한다(#915). 세션 끝은 브라우저 읽기 하나에 401을 돌려 흉내 낸다.
 */
import { expect, test } from '@playwright/test';

import { signedInStorageState } from './support/session-fixture';
import { WORK_SESSION_COOKIE_PREFIX } from './support/work/account';
import { nameSearch, workReady } from './support/work/work-page';

// 이름으로 찾기는 브라우저가 직접 다시 읽는 일이라 서버 렌더를 거치지 않고 transport의 브라우저 갈래를 지난다.
test.use({ storageState: signedInStorageState('127.0.0.1', `${WORK_SESSION_COOKIE_PREFIX}3`) });

test('쓰던 중 API가 401을 돌려주면 같은 주소에서 화면 전체가 로그인 안내로 바뀌고 뒤 화면은 눌리지 않는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/work');
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();

  await workReady(page);
  // 화면이 열린 뒤에 세션이 끝났다. 이제부터 브라우저의 API 요청은 모두 401 Problem을 받는다.
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'https://eatbid.dev/problems/unauthenticated',
        title: 'Authentication required',
        status: 401,
        code: 'UNAUTHENTICATED',
        requestId: 'e2e-401'
      })
    })
  );
  await nameSearch(page).fill('윤슬');

  const takeover = page.locator('[data-slot="sign-in-required"]');
  await expect(
    takeover.getByRole('heading', { name: '로그인이 필요해요', level: 1 })
  ).toBeVisible();
  await expect(takeover.getByRole('button', { name: 'Google로 로그인' })).toBeVisible();
  // 로그인 화면으로 말없이 옮기지 않는다 — 다시 로그인하면 보던 화면으로 돌아오도록 주소가 그대로다.
  await expect(page).toHaveURL(/\/work(?:\?|$)/);
  // 낭독기가 새 상태부터 읽도록 제목이 초점을 받고, 가려진 뒤 화면은 inert라 Tab이 새지 않는다.
  await expect(takeover.getByRole('heading', { name: '로그인이 필요해요' })).toBeFocused();
  await expect
    .poll(() =>
      page
        .getByRole('searchbox', { name: '학교·지역 이름으로 찾기', includeHidden: true })
        .evaluate((element) => element.closest('[inert]') !== null)
    )
    .toBe(true);
  await page.screenshot({ path: 'test-results/foundation/sign-in-required-1366.png' });
});

/**
 * 칸 경계가 실패할 때 그리는 꼴(보이지 않는 뼈대 + 같은 grid 칸에 겹친 실패 덩이)을 실제 앱 CSS가 실린 화면에 붙여, 불러오는 중에서
 * 실패로 바뀔 때 아래 칸이 움직이지 않는지(layout-shift 0) 잰다. 꼴은 `section-boundary.tsx`의 실패 갈래와 같은 class다 — 단위
 * 시험(`section-boundary.test.tsx`)이 그 DOM 꼴을, 이 시험이 그 꼴의 배치 결과를 본다.
 */
test('칸이 불러오는 중에서 실패로 바뀌어도 칸 높이가 그대로라 아래 칸이 밀리지 않는다(흔들림 0)', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/work');
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible();

  const result = await page.evaluate(async () => {
    const skeleton = `<div class="grid gap-2">${'<div class="h-5 rounded-control bg-muted"></div>'.repeat(8)}</div>`;
    const stage = document.createElement('div');
    stage.style.cssText = 'position:absolute;top:0;left:0;width:640px;background:white;z-index:60';
    stage.innerHTML = `<div data-slot="section-boundary" id="probe">${skeleton}</div><p id="below">아래 칸</p>`;
    document.body.append(stage);
    const probe = stage.querySelector('#probe')!;
    const below = stage.querySelector('#below')!;
    const before = below.getBoundingClientRect().top;

    // 화면 자체(넣을 공고)가 늦게 그리는 이동은 이 시험의 대상이 아니다. 원천이 시험 무대 안에 있는 이동만 센다.
    type Shift = PerformanceEntry & { value: number; sources?: { node?: Node | null }[] };
    let shift = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Shift[]) {
        if (entry.sources?.some((source) => source.node != null && stage.contains(source.node))) {
          shift += entry.value;
        }
      }
    });
    observer.observe({ type: 'layout-shift', buffered: false });

    probe.innerHTML = `<div data-failed="read-failed" class="grid">
      <div aria-hidden="true" inert class="invisible col-start-1 row-start-1">${skeleton}</div>
      <div class="col-start-1 row-start-1 self-start"><div role="alert" class="rounded-panel border bg-card p-5">
        <div class="text-body font-bold">명단을 불러오지 못했어요</div><button class="mt-2">다시 시도</button>
      </div></div></div>`;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await new Promise((done) => setTimeout(done, 300));
    observer.disconnect();
    const moved = below.getBoundingClientRect().top - before;

    // 음성 대조: 뼈대를 남기지 않고 실패 덩이만 그리면 아래 칸이 움직인다 — 이 측정이 흔들림을 잡을 수 있다는 증거다.
    probe.innerHTML = `<div role="alert" class="rounded-panel border bg-card p-5"><div class="text-body font-bold">명단을 불러오지 못했어요</div></div>`;
    const movedWithoutReserve = below.getBoundingClientRect().top - before;
    return { moved, shift, movedWithoutReserve };
  });

  expect(result.moved).toBe(0);
  expect(result.shift).toBe(0);
  expect(result.movedWithoutReserve).not.toBe(0);
});
