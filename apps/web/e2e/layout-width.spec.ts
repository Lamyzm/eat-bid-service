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

// 상한 숫자는 eatbid.css 토큰과 같아야 한다. 토큰이 사라지거나 바뀌면 이 단언이 먼저 깨진다.
const CONTENT_CAP = { narrow: 1120, wide: 1760, fill: 2560 } as const;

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
        const style = getComputedStyle(element);
        // 내용 폭은 브라우저가 푼 가운데 줄(content)의 폭이다. 자식이 스스로 더 좁게 묶은 칸은 폭 종류가 아니다.
        const tracks = style.gridTemplateColumns.split(' ').map((value) => Number.parseFloat(value));
        const inner = element.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
        const title = element.querySelector('h1')?.getBoundingClientRect();
        return {
          kind: element.getAttribute('data-page-frame'),
          frame: `${Math.round(box.left)}:${Math.round(box.width)}`,
          content: tracks.length === 3 ? Math.round(tracks[1] ?? 0) : null,
          inner: Math.round(inner),
          titleLeft: title === undefined ? null : Math.round(title.left),
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      const cap = Object.entries(CONTENT_CAP).find(([kind]) => kind === measured.kind)?.[1];
      expect(cap, `${path} 폭 종류`).toBeDefined();
      // 소수점 폭을 반올림한 두 값이라 1px 안에서 같으면 같다.
      const expected = Math.min(cap ?? 0, measured.inner);
      expect(Math.abs((measured.content ?? -10) - expected), `${path} 내용 폭`).toBeLessThanOrEqual(1);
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
