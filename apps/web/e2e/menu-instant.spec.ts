/**
 * @module 책임: 한 화면을 몇 분 본 뒤 메뉴를 눌러도 서버 응답을 기다리지 않고 그 화면의 틀과 뼈대가 바로 서는지 프로덕션 build에서
 * 검사한다(#366). dev는 링크를 미리 받지 않으므로 이 판정은 프로덕션 build에서만 뜻이 있다.
 *
 * 운영에서 막 연 탭은 23ms에 뼈대가 섰지만 6분 둔 탭은 702ms 동안 화면이 멈췄다. 미리 받은 틀의 수명(`staleTimes.static`)이 5분이라
 * 그 뒤에는 틀부터 서버에서 다시 받았기 때문이다. 시험은 시계를 10분 앞당기고 그 뒤의 서버 응답을 일부러 늦춰, 틀을 다시 받아야 하는
 * 설정이면 주소가 1초 안에 바뀌지 않아 실패하게 한다.
 */
import { expect, test } from '@playwright/test';

/** 기본 수명 5분을 넘기고 지금 수명 한 시간 안에 드는 시간이다. */
const IDLE = '10:00';
/** 서버 응답을 늦추는 시간이다. 화면이 바로 서야 하는 시간(1초)보다 충분히 길다. */
const SERVER_DELAY_MILLISECONDS = 3_000;
const INSTANT_MILLISECONDS = 1_000;

test('화면을 10분 본 뒤 메뉴를 눌러도 자료를 기다리지 않고 그 화면 뼈대가 바로 선다', async ({
  page
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/results');
  await expect(page.getByRole('heading', { name: '결과', level: 1 })).toBeAttached();
  // 메뉴 링크가 다음 화면 틀을 미리 받을 때까지 기다린다.
  await page.waitForLoadState('networkidle');
  await page.clock.fastForward(IDLE);

  // 이제부터 넣을 공고 화면으로 가는 서버 요청은 미리 받기든 이동이든 모두 늦는다. 틀을 다시 받아야 하면 화면이 그만큼 멈춘다.
  await page.route(
    (url) => url.pathname === '/work',
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MILLISECONDS));
      await route.continue();
    }
  );
  await page
    .getByRole('navigation', { name: '주 메뉴' })
    .getByRole('link', { name: '넣을 공고' })
    .click();
  await expect(page).toHaveURL(/\/work$/, { timeout: INSTANT_MILLISECONDS });
  await expect(page.getByRole('heading', { name: '넣을 공고', level: 1 })).toBeVisible({
    timeout: INSTANT_MILLISECONDS
  });
  await expect(page.locator('[data-slot="skeleton"]').first()).toBeVisible({
    timeout: INSTANT_MILLISECONDS
  });
});
