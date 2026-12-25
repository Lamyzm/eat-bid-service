/** @module 책임: 다시 보기가 열린 주소를 읽고, 바로 앞 방문 기록이 다시 보기를 열기 전의 같은 화면인지 견준다. 주소를 바꾸는 일은 `use-replay-address`가 한다. */
import { REPLAY_SEARCH_KEY } from '@/app/(workspace)/openings/_utils/openings-search';

/** 다시 보기를 열 때 함께 적는 값이다. 그 전에는 화면이 정한 값이라 주소에 없을 수 있다. */
const PINNED = new Set(['day', 'area']);

/** 화면 상태가 아니라 주소를 읽는다. 뒤로 가기 직후에는 화면이 아직 옛 값을 쥐고 있다. */
export const replayInAddress = (): string | null =>
  new URLSearchParams(window.location.search).get(REPLAY_SEARCH_KEY);

/** 링크로 처음부터 재생한 공고다. 그 공고를 떠나면 잊어, 뒤로 갔다가 앞으로 가기로 돌아오면 결과 장면이 열린다. */
export function playedIn(
  played: string | null,
  { auctionId, asking }: { readonly auctionId: string | null; readonly asking: boolean }
): string | null {
  return asking || played === auctionId ? auctionId : null;
}

/** 다시 보는 동안 사업장을 바꿨으면 같은 화면이 아니다. 그때는 뒤로 가지 않고 주소만 비워 고른 값을 남긴다. */
export function isDayBehind(behind: string | null | undefined, now: string): boolean {
  if (behind == null) return false;
  const [before, after] = [new URL(behind), new URL(now)];
  if (before.pathname !== after.pathname || before.searchParams.has(REPLAY_SEARCH_KEY))
    return false;
  const keys = new Set([...before.searchParams.keys(), ...after.searchParams.keys()]);
  keys.delete(REPLAY_SEARCH_KEY);
  return [...keys].every((key) => {
    const value = before.searchParams.get(key);
    return value === after.searchParams.get(key) || (value === null && PINNED.has(key));
  });
}
