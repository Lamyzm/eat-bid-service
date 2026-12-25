/**
 * @module 책임: 위 메뉴를 눌러 화면을 옮기는 동안 위 머리 안쪽(로고·메뉴·계정 자리)의 x·폭과 문서의 보이는 폭이 한 프레임도 바뀌지
 * 않는지 잰다(#1171, 불만 29·30). 다 뜬 화면 사진으로는 보이지 않는 결함이라 이동 내내 프레임마다 기록한다 — 화면마다 머리 폭이
 * 다르던 때는 새 화면 뼈대가 다 뜬 화면과 다른 꼴을 쥔 0.9초 동안 머리가 좁아졌다 늘어났고, 스크롤 막대가 생기고 사라지며 폭이 흔들렸다.
 */
import { expect, test, type Page } from '@playwright/test';

import { signedInStorageState } from './support/session-fixture';
import { WORK_SESSION_COOKIE_PREFIX } from './support/work/account';

// 넣을 공고의 자료는 그 화면 전용 계정(사업장 10곳)만 가지고 있다.
test.use({ storageState: signedInStorageState('127.0.0.1', `${WORK_SESSION_COOKIE_PREFIX}10`) });

/** 머리 폭 결함은 넓은 창에서 크게 보였다(2560 넣을 공고 → 결과). PC 기본 폭과 넓은 폭 둘을 본다. */
const WIDTHS = [1366, 2560] as const;
/** 위 메뉴 넷을 한 바퀴 돈다. 이름은 화면의 메뉴 글자다. */
const MENU = ['결과', '성적', '심화 분석', '넣을 공고'] as const;

type Frame = { readonly left: number; readonly width: number; readonly viewport: number };

/** 프레임마다 머리 안쪽 자리와 보이는 폭을 적는다. 클라이언트 이동은 문서를 바꾸지 않아 한 번 건 기록기가 이동 내내 산다. */
async function startRecorder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as {
      eatbidHeaderFrames: unknown[];
      eatbidHeaderStop?: boolean;
    };
    target.eatbidHeaderFrames = [];
    target.eatbidHeaderStop = false;
    const tick = () => {
      if (target.eatbidHeaderStop) return;
      const inner = document.querySelector('[data-slot="workspace-header-inner"]');
      if (inner !== null) {
        const box = inner.getBoundingClientRect();
        target.eatbidHeaderFrames.push({
          left: box.left,
          width: box.width,
          viewport: document.documentElement.clientWidth
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopRecorder(page: Page): Promise<readonly Frame[]> {
  return page.evaluate(() => {
    const target = window as unknown as { eatbidHeaderFrames: Frame[]; eatbidHeaderStop?: boolean };
    target.eatbidHeaderStop = true;
    return target.eatbidHeaderFrames;
  });
}

/** 기록에서 서로 다른 값을 모은다. 반 픽셀 안은 글꼴 부드럽게 그리기라 같은 값으로 본다. */
function distinct(values: readonly number[]): readonly number[] {
  const rounded = values.map((value) => Math.round(value * 2) / 2);
  return [...new Set(rounded)];
}

for (const width of WIDTHS) {
  test(`위 메뉴로 화면을 옮기는 동안 위 머리 안쪽 x·폭과 보이는 폭이 한 프레임도 바뀌지 않는다 (${width}px)`, async ({
    page
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/work');
    await expect(page.locator('#main-content [data-slot="expand-board"]').first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    const frames: Frame[] = [];
    for (const label of MENU) {
      await startRecorder(page);
      await page
        .getByRole('navigation', { name: '주 메뉴' })
        .getByRole('link', { name: label, exact: true })
        .click();
      await expect(
        page
          .getByRole('navigation', { name: '주 메뉴' })
          .getByRole('link', { name: label, exact: true })
      ).toHaveAttribute('aria-current', 'page');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(300);
      const recorded = await stopRecorder(page);
      expect(recorded.length, `${label}로 옮기는 동안 잰 프레임`).toBeGreaterThan(0);
      frames.push(...recorded);
    }
    expect(distinct(frames.map((frame) => frame.left)), '위 머리 안쪽 x').toHaveLength(1);
    expect(distinct(frames.map((frame) => frame.width)), '위 머리 안쪽 폭').toHaveLength(1);
    expect(distinct(frames.map((frame) => frame.viewport)), '보이는 폭(스크롤 막대)').toHaveLength(
      1
    );
  });
}
