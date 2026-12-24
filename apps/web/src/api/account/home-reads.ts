/**
 * @module 책임: 홈 첫 화면이 서버에서 먼저 읽는 두 사실 — 홈 기본 칸과 낙찰 순위 — 의 읽는 꼴을 정한다. 요청 쿠키를 싣는 transport는 `server.ts`가 넣는다.
 */
import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyHomeWith,
  getMyWinnerRankingWith,
  type MyHomeRead,
  type MyWinnerRankingRead
} from './home';

export interface HomeServerReads {
  /** 홈 기본 칸의 계정 사실이다. */
  readonly getMyHomeFromServer: (businessIds: readonly string[]) => Promise<MyHomeRead>;
  /** `낙찰 1위 업체` 기본 칸이다. 달마다 누적은 펼칠 때 브라우저가 묻는다. */
  readonly getMyWinnerRankingFromServer: (
    businessIds: readonly string[]
  ) => Promise<MyWinnerRankingRead>;
}

export function homeServerReadsWith(request: ContractRequest): HomeServerReads {
  return {
    getMyHomeFromServer: async (businessIds) => await getMyHomeWith(request, { businessIds }),
    getMyWinnerRankingFromServer: async (businessIds) =>
      await getMyWinnerRankingWith(request, { businessIds, cumulative: false })
  };
}
