/**
 * @module 책임: 결과 펼침판이 서버에서 먼저 읽는 네 조회의 읽는 꼴을 정한다. 요청 쿠키를 싣는 transport는 `server.ts`가 넣는다.
 */
import type { ContractRequest } from '../_transport/request-contract';
import type { MyValueMethodWinsRead, MyWinnerRankingRead } from './home';
import {
  getResultMethodsWith,
  getResultPeriodsWith,
  getResultWinnersWith,
  listResultAuctionsWith,
  type ResultAuctionsRead,
  type ResultPeriodsRead,
  type ResultScope
} from './result-board';

export interface ResultBoardServerReads {
  readonly getResultPeriodsFromServer: (
    scope: ResultScope,
    detail: 'months' | 'face'
  ) => Promise<ResultPeriodsRead>;
  readonly getResultMethodsFromServer: (scope: ResultScope) => Promise<MyValueMethodWinsRead>;
  readonly getResultWinnersFromServer: (scope: ResultScope) => Promise<MyWinnerRankingRead>;
  /** 접은 칸이 보이는 최근 공고다. 거름과 건수는 펼칠 때 브라우저가 묻는다. */
  readonly listResultAuctionsFromServer: (scope: ResultScope) => Promise<ResultAuctionsRead>;
}

export function resultBoardServerReadsWith(request: ContractRequest): ResultBoardServerReads {
  return {
    getResultPeriodsFromServer: async (scope, detail) =>
      await getResultPeriodsWith(request, { scope, detail }),
    getResultMethodsFromServer: async (scope) =>
      await getResultMethodsWith(request, { scope, detail: 'span' }),
    getResultWinnersFromServer: async (scope) =>
      await getResultWinnersWith(request, { scope, winnerId: null }),
    listResultAuctionsFromServer: async (scope) =>
      await listResultAuctionsWith(request, {
        scope,
        page: { filter: { kind: 'all' }, q: '', cursor: null, counts: false }
      })
  };
}
