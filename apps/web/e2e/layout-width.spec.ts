/**
 * @module 책임: 넓은 창(1366~3840)에서 화면을 옮겨도 틀과 위 머리는 한 자리, 내용 폭은 세 갈래 이하, 내용 덩이의 좌우 여백이 같고
 * 판 꼴·줄기 화면의 제목이 로고와 한 세로줄이며 문서가 옆으로 밀리지 않는지 숫자로 검사한다(#971, #1171,
 * screen-system §4 꼴 문법). 1366 하나로만 보면 어느 꼴도 상한에 닿지 않아 정렬이 보이지 않는다. panels와 줄기로 펼친 flow는 틀
 * 전부를 쓰고, 틀이 칸 늘리기의 기준 container(`page`)인지도 함께 잰다(#914).
 */
import { expect, test } from '@playwright/test';

import { FIXTURE_FIRM_ID } from './support/firm-fixture';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

// 업무 셸(위 머리) 아래 화면을 꼴마다 넣는다. narrow는 약관·방침, flow는 결과·성적·심화 분석(잠시),
// panels는 학교 상세·업체 상세다. 공고 상세·홈·넣을 공고는 창에 꼭 맞는 펼침판이라 이 틀을 쓰지 않는다(auction-detail-fit·home-screen·work-tiles가 잰다). 꼴은 화면이 고른 값을 읽어 판정하므로 화면이 꼴을 옮겨도 이 목록은 그대로 둔다.
// 운영 화면은 왼쪽 메뉴가 있는 다른 셸이라 제목 x를 같은 줄로 대지 않는다.
// 결과(`/results`)는 홈처럼 펼침판 틀이라 여기에 없다. 창 크기마다의 넘침과 겹침은 `result-windows.spec.ts`가 잰다(#1180).
const ROUTES = [
  '/terms',
  '/privacy',
  '/results/others',
  '/review',
  `/organizations/${FIXTURE_SCHOOL_ID}`,
  // 업체 찾기(flow)·업체 상세(panels)다(#1005). 이 스위트의 web은 업체 화면 플래그를 연 web이다.
  '/firms?q=%EA%B0%80%EB%9E%8C',
  `/firms/${FIXTURE_FIRM_ID}`,
  '/analysis',
  '/analysis/national',
  '/analysis/areas/4901'
] as const;

// 상한 숫자는 eatbid.css 토큰과 같아야 한다. 토큰이 사라지거나 바뀌면 이 단언이 먼저 깨진다. panels는 상한이 없어 틀 안쪽 전부다.
const CONTENT_CAP = { narrow: 672, flow: 1360, panels: Number.POSITIVE_INFINITY } as const;
// 줄기로 나뉘는 flow 틀이 줄기 k개 덩이까지 펼쳐지는 창 폭 띠다(workspace-layout.css). 목록이 짧으면 data-streams-max에서 멈춘다.
const STREAM_BANDS = [
  [2, 2277],
  [3, 3369],
  [4, 4461],
  [5, 5553],
  [6, 6645]
] as const;
function streamCap(width: number, most: number): number | null {
  const band = STREAM_BANDS.filter(([, from]) => width >= from).at(-1)?.[0];
  if (band === undefined || most < 2) return null;
  const streams = Math.min(band, most);
  return streams * 1360 + (streams - 1) * 12 + 24;
}

const SIZES = [
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160]
] as const;

for (const [width, height] of SIZES) {
  test(`${width}폭에서 화면을 옮겨도 머리·틀 한 자리·내용 폭 셋 이하·내용 가운데·꽉 찬 화면 제목이 로고 줄이고 문서가 옆으로 밀리지 않는다`, async ({
    page
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const frameBox = new Set<string>();
    const contentWidth = new Set<number>();
    // 위 머리 안쪽은 모든 화면에서 한 폭이다(#1171). 화면마다 다르면 메뉴를 눌러 옮기는 동안 머리가 좁아졌다 늘어난다.
    const headerBox = new Set<string>();
    const titleX = new Map<string, Set<number>>();
    for (const path of ROUTES) {
      await page.goto(path);
      // 이동을 빠르게 하려고 미리 받아 둔 다른 화면 사본이 DOM에 함께 있을 수 있어 보이는 본문 안에서만 찾는다.
      const frame = page.locator('#main-content [data-page-frame]');
      await expect(frame.locator('h1')).toBeVisible();
      // 화면이 스트리밍으로 다시 그려지는 순간 잡은 요소가 떨어져 나가면 계산값이 비어 NaN이 된다. 그려지기를 마친 뒤 잰다.
      await page.waitForLoadState('networkidle');
      const measured = await frame.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const header = document
          .querySelector('[data-slot="workspace-header-inner"]')
          ?.getBoundingClientRect();
        const style = getComputedStyle(element);
        // 내용 폭은 브라우저가 푼 grid 한 줄의 폭이다. 자식이 스스로 더 좁게 묶은 칸은 폭 종류가 아니다.
        // 계산된 값에서 px 숫자만 뽑아, 화면이 칸을 더 나눴다면 한 줄이 아니라는 것도 함께 잡는다.
        const tracks = [...style.gridTemplateColumns.matchAll(/(-?[\d.]+)px/g)].map((match) =>
          Number.parseFloat(match[1] ?? '0')
        );
        const inner =
          element.clientWidth -
          Number.parseFloat(style.paddingLeft) -
          Number.parseFloat(style.paddingRight);
        // 제목이 화면 읽개 전용(sr-only, absolute)인 화면은 grid 줄을 따르지 않으므로 줄 안에 선 첫 자식으로 왼쪽 끝을 잰다.
        const heading = element.querySelector('h1');
        const inFlow =
          heading !== null && getComputedStyle(heading).position !== 'absolute'
            ? heading
            : [...element.children].find(
                (child) => getComputedStyle(child).position !== 'absolute'
              );
        // 줄기를 갖춘 흐름 틀은 틀 칸이 늘 전부이고 덩이(틀의 자식)가 1360에서 멈춘다. 그 틀은 가장 넓은 덩이로 왼쪽 끝과 폭을 잰다.
        const streams = element.hasAttribute('data-page-streams');
        const block = [...element.children]
          .filter((child) => getComputedStyle(child).position !== 'absolute')
          .toSorted((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
        const title = (streams && block !== undefined ? block : inFlow)?.getBoundingClientRect();
        const logo = document
          .querySelector('[data-slot="workspace-header-inner"]')
          ?.firstElementChild?.getBoundingClientRect();
        // 내용 덩이(grid 한 줄)의 좌우 여백이다. 틀 안쪽에서 한 줄이 가운데에 서면 둘이 같다.
        const trackPx = tracks.length === 1 ? (tracks[0] ?? 0) : 0;
        const track =
          streams && block !== undefined ? block.getBoundingClientRect().width : trackPx;
        const innerLeft = box.left + Number.parseFloat(style.paddingLeft);
        const trackLeft = title === undefined ? innerLeft : title.left;
        return {
          kind: element.getAttribute('data-page-frame'),
          streams: element.hasAttribute('data-page-streams'),
          most: Number(element.querySelector('.live-list')?.getAttribute('data-streams-max') ?? 1),
          header:
            header === undefined ? null : `${Math.round(header.left)}:${Math.round(header.width)}`,
          sideGap: Math.round(trackLeft - innerLeft),
          otherSideGap: Math.round(innerLeft + inner - (trackLeft + track)),
          frame: `${Math.round(box.left)}:${Math.round(box.width)}`,
          content: tracks.length === 1 ? Math.round(track) : null,
          inner: Math.round(inner),
          titleLeft: title === undefined ? null : Math.round(title.left),
          logoLeft: logo === undefined ? null : Math.round(logo.left),
          container: `${style.containerName}/${style.containerType}`,
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      const bandCap = measured.streams ? streamCap(width, measured.most) : null;
      const spread = bandCap !== null;
      const cap =
        bandCap ?? Object.entries(CONTENT_CAP).find(([kind]) => kind === measured.kind)?.[1];
      expect(cap, `${path} 폭 종류`).toBeDefined();
      // 소수점 폭을 반올림한 두 값이라 1px 안에서 같으면 같다.
      const expected = Math.min(cap ?? 0, measured.inner);
      expect(Math.abs((measured.content ?? -10) - expected), `${path} 내용 폭`).toBeLessThanOrEqual(
        1
      );
      frameBox.add(measured.frame);
      if (measured.header !== null) headerBox.add(measured.header);
      if (measured.content !== null) contentWidth.add(measured.content);
      if (measured.titleLeft !== null && measured.kind !== null) {
        // 제목 자리는 꼴과 펼침에 따라 갈린다(narrow 가운데, flow 가운데, panels·줄기 꽉 채움).
        const place =
          measured.kind === 'narrow'
            ? 'narrow'
            : measured.kind === 'panels' || spread
              ? 'full'
              : 'flow';
        titleX.set(place, (titleX.get(place) ?? new Set()).add(measured.titleLeft));
      }
      expect(measured.overflow, `${path} 가로 넘침`).toBeLessThanOrEqual(0);
      // 화면이 넓은 창에서 칸을 더하는 기준은 틀 container다. 이름이 바뀌면 화면들의 `@container/page` 질의가 말없이 죽는다.
      expect(measured.container, `${path} 틀 container`).toBe('page/inline-size');
      // 넓은 창에서 남는 폭이 한쪽 바탕으로 몰리지 않는다 — 내용 덩이의 좌우 여백이 같다(#971).
      expect(
        Math.abs(measured.sideGap - measured.otherSideGap),
        `${path} 좌우 여백 ${measured.sideGap}·${measured.otherSideGap}`
      ).toBeLessThanOrEqual(1);
      // 위 머리 안쪽은 늘 꽉 채운 한 폭이라 판 꼴·줄기 화면은 로고·화면 제목의 왼쪽 끝이 한 세로줄이다(#305, #971). 가운데 선
      // flow·narrow 화면은 내용이 상한에 닿는 넓은 창에서 로고보다 안쪽에 서고, 상한에 닿지 않는 창에서는 같은 줄이다.
      if (measured.kind === 'panels' || spread) {
        expect(measured.titleLeft, `${path} 로고와 제목 x`).toBe(measured.logoLeft);
      } else if (measured.titleLeft !== null && measured.logoLeft !== null) {
        expect(
          measured.titleLeft,
          `${path} 가운데 화면 제목은 로고 줄이거나 안쪽`
        ).toBeGreaterThanOrEqual(measured.logoLeft);
      }
    }
    expect([...frameBox], '틀 자리').toHaveLength(1);
    // 어느 꼴로 옮겨도 위 머리 안쪽(로고·메뉴·계정)이 움직이지 않는다.
    expect([...headerBox], '머리 자리').toHaveLength(1);
    expect(contentWidth.size, `내용 폭 ${[...contentWidth].join('·')}`).toBeLessThanOrEqual(3);
    for (const [kind, xs] of titleX) expect([...xs], `${kind} 제목 x`).toHaveLength(1);
  });
}

// 화면 안에서 메뉴로 옮기면 Cache Components가 앞 화면을 숨긴 채 DOM에 보관한다. 머리가 화면 꼴을 따르면 숨은 사본이나 새 화면 뼈대가
// 머리를 끌고 가 로고가 튄다(#971, #1171). 머리는 꼴과 상관없이 한 자리다.
test('넓은 창에서 가운데 화면과 꽉 채움 화면을 앱 안에서 오가도 머리 안쪽이 한 자리다', async ({
  page
}) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  const headerLeft = () =>
    page
      .locator('[data-slot="workspace-header-inner"]')
      .evaluate((element) => Math.round(element.getBoundingClientRect().left));
  // 위 메뉴의 화면은 모두 꽉 채움이거나 펼침판이다. 가운데 화면에서 메뉴로 나갔다가 뒤로 돌아와 앱 안 이동 두 방향을 모두 지난다.
  await page.goto('/results/others');
  await expect(page.locator('#main-content [data-page-frame="flow"] h1')).toBeAttached();
  expect(await headerLeft(), '가운데 화면의 머리').toBe(0);
  await page.getByRole('link', { name: '넣을 공고', exact: true }).click();
  // 개발 서버가 `/work`를 이때 컴파일하면 주소가 늦게 바뀐다. 여기서는 머리의 자리를 보고, 이동 속도는 `menu-instant`가 production build로 잰다.
  await expect(page).toHaveURL(/\/work/, { timeout: 60_000 });
  const notices = page.locator('#main-content h1', { hasText: '넣을 공고' });
  await expect(notices).toBeVisible();
  expect(await headerLeft(), '꽉 채움 화면의 머리').toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/results\/others/);
  await expect(notices).toBeHidden();
  await expect(page.locator('#main-content [data-page-frame="flow"] h1')).toBeAttached();
  expect(await headerLeft(), '돌아온 가운데 화면의 머리').toBe(0);
});
