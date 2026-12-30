/**
 * @module 책임: 공고 상세에 들어오기 전 화면이 방문 기록에서 몇 칸 뒤인지 찾는다. 상세 안에서 칸을 펼치거나 조건을 바꾼 기록은 같은 화면이라, 로그인 화면은
 * 지나온 길이라 건너뛴다. 브라우저를 직접 읽지 않고 넘겨받은 주소만 견준다.
 */
import type { Route } from 'next';

/** 이미 로그인한 사람이 이 화면을 열면 보던 화면으로 되돌아온다. 돌아갈 자리로 세면 꺾쇠를 눌러도 같은 공고가 다시 뜬다. */
const LOGIN_PATH: Route = '/login';

function pathOf(address: string): string {
  return new URL(address).pathname;
}

/**
 * 뒤로 갈 칸 수다. 앞 기록이 모두 이 공고나 로그인 화면이거나 앞 기록이 없으면 null이다. 주소를 알려 주지 않는 기록은 이 공고가 아닌 것으로
 * 본다 — 다른 화면이 주소를 숨겼을 때만 비어 있다.
 */
export function stepsBack(urls: readonly (string | null)[], index: number): number | null {
  const now = urls[index];
  if (now == null) return null;
  const here = pathOf(now);
  const entered = urls.slice(0, index).findLastIndex((url) => {
    if (url === null) return true;
    const path = pathOf(url);
    return path !== here && path !== LOGIN_PATH;
  });
  return entered === -1 ? null : index - entered;
}

const LANDINGS = ['/home', '/results', '/openings', '/work'] as const;
export type Landing = (typeof LANDINGS)[number];

/**
 * 새 탭으로 연 상세에는 앞 기록이 없고 연 화면의 주소(`document.referrer`)만 남는다. 홈·결과·전국 개찰·넣을 공고에서 연 탭이면 그 화면이고, 아니면
 * null이다. 보던 조건은 연 탭에 그대로 남아 있으므로 새 탭에는 옮기지 않는다.
 */
export function openedFrom(referrer: string, origin: string): Landing | null {
  if (!URL.canParse(referrer)) return null;
  const from = new URL(referrer);
  if (from.origin !== origin) return null;
  return LANDINGS.find((landing) => landing === from.pathname) ?? null;
}
