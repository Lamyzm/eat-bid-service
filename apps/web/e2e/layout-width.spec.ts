/**
 * @module 책임: 넓은 창(1366~3840)에서 화면을 옮겨도 틀은 한 자리, 내용 폭은 세 갈래 이하, 화면 제목의 왼쪽 끝은 한 x이고 문서가
 * 옆으로 밀리지 않는지 숫자로 검사한다(가이드 P16 A안, #569). 1366 하나로만 보면 어느 폭 종류도 상한에 닿지 않아 제목이 튀는 것이
 * 보이지 않는다.
 */
import { expect, test } from '@playwright/test';

import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

// 업무 셸(위 머리) 아래 화면을 폭 종류마다 하나 이상 넣는다. narrow는 약관·방침, wide는 결과·넣을 공고·성적·학교, fill은
// 심화 분석·공고 상세다. 운영 화면은 왼쪽 메뉴가 있는 다른 셸이라 제목 x를 같은 줄로 대지 않는다.
const ROUTES = [
  '/terms',
  '/privacy',
  '/today',
  '/work',
  '/review',
  `/organizations/${FIXTURE_SCHOOL_ID}`,
  '/floor',
  '/auctions/9007199254740993'
] as const;

const SIZES = [
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160]
] as const;

for (const [width, height] of SIZES) {
  test(`${width}폭에서 화면을 옮겨도 틀 한 자리·내용 폭 셋 이하·제목 x 하나이고 문서가 옆으로 밀리지 않는다`, async ({
    page
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const frameBox = new Set<string>();
    const contentWidth = new Set<number>();
    const titleX = new Set<number>();
    for (const path of ROUTES) {
      await page.goto(path);
      const frame = page.locator('[data-page-frame]');
      await expect(frame.locator('h1')).toBeVisible();
      const measured = await frame.evaluate((element) => {
        const box = element.getBoundingClientRect();
        // 머리 줄(첫 자식) 아래 내용 자식 가운데 가장 넓은 것이 그 화면의 내용 폭이다. 좁게 묶인 글 한 단은 폭 종류가 아니다.
        const contentWidths = [...element.children].slice(1).map((child) => child.getBoundingClientRect().width);
        const title = element.querySelector('h1')?.getBoundingClientRect();
        return {
          frame: `${Math.round(box.left)}:${Math.round(box.width)}`,
          content: contentWidths.length === 0 ? null : Math.round(Math.max(...contentWidths)),
          titleLeft: title === undefined ? null : Math.round(title.left),
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      frameBox.add(measured.frame);
      if (measured.content !== null) contentWidth.add(measured.content);
      if (measured.titleLeft !== null) titleX.add(measured.titleLeft);
      expect(measured.overflow, `${path} 가로 넘침`).toBeLessThanOrEqual(0);
    }
    expect([...frameBox], '틀 자리').toHaveLength(1);
    expect(contentWidth.size, `내용 폭 ${[...contentWidth].join('·')}`).toBeLessThanOrEqual(3);
    expect([...titleX], '제목 x').toHaveLength(1);
  });
}
