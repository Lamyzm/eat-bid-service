/**
 * @module 책임: 결과 펼침판(`/results`, #1180)이 읽는 네 조회를 새 홈 시험과 같은 원천 줄에서 세어 답하는 브라우저 검증 전용 fixture 응답기다. 홈의 요청(고른 달의
 * 날짜별 숫자와 놓친 목록, 최근 1년 순위)에는 답하지 않고 홈 응답기에 넘긴다. 제품 코드는 import하지 않는다.
 */
import {
  VALUE_METHODS,
  myResultAuctionsV1Operations,
  myResultPeriodsV1Operations,
  myValueMethodWinsV1Operations,
  myWinnerRankingV1Operations
} from '@eatbid/contracts/api/v1/me';

import { homeAccountOf, type HomeAccount } from './home/account';
import { homeAccountInput } from './my-home-fixture';
import {
  auctionsResponse,
  boardMethodsResponse,
  boardRankingResponse,
  periodsResponse
} from './result-board/responses';
import { ownerBusinessCountOf } from './session-fixture';

const SLOW_MILLISECONDS = 1_800;

const problem = (status: 403 | 503, code: string) =>
  Response.json(
    {
      type: `https://eatbid.dev/problems/${code.toLowerCase().replaceAll('_', '-')}`,
      title: '읽을 수 없음',
      status,
      code,
      requestId: `fixture-results-${status}`
    },
    { status }
  );

/** 여러 화면을 함께 도는 시험의 계정(`fixture-owner-N`, `fixture-session`)도 같은 원천 줄로 답한다. 로그인하지 않았으면 없다. */
function boardAccountOf(request: Request): HomeAccount | undefined {
  const home = homeAccountOf(request);
  if (home !== undefined) return home;
  const count = ownerBusinessCountOf(request);
  return count === null ? undefined : { key: `owner-${count}`, count, scene: 'usual' };
}

export async function resultBoardResponse(request: Request): Promise<Response | undefined> {
  const account = boardAccountOf(request);
  if (account === undefined) return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const operation = [
    myResultPeriodsV1Operations.getMyResultPeriods,
    myValueMethodWinsV1Operations.getMyValueMethodWins,
    myWinnerRankingV1Operations.getMyWinnerRanking,
    myResultAuctionsV1Operations.listMyResultAuctions
  ].find((entry) => entry.openApiPath === pathname);
  const fromMonth = searchParams.get('fromMonth');
  const throughMonth = searchParams.get('throughMonth');
  // 홈은 달 구간 없이 묻거나 고른 달의 날짜나 목록을 묻는다.
  if (operation === undefined || fromMonth === null || throughMonth === null) return undefined;
  if (searchParams.has('daysOfMonth') || searchParams.has('missedMethod')) return undefined;
  if (account.scene === 'slow') await Bun.sleep(SLOW_MILLISECONDS);

  const input = homeAccountInput(account, searchParams.getAll('businessId'));
  if (input === 'forbidden') return problem(403, 'FORBIDDEN');
  const span = { ...input, fromMonth, throughMonth };
  const include = searchParams.getAll('include');

  switch (operation) {
    case myResultPeriodsV1Operations.getMyResultPeriods:
      // `down`은 기간 집계만 끊긴 계정이다. 나머지 칸은 그대로 선다.
      if (account.scene === 'down') return problem(503, 'DEPENDENCY_UNAVAILABLE');
      return Response.json(periodsResponse({ ...span, include }));
    case myValueMethodWinsV1Operations.getMyValueMethodWins:
      return Response.json(boardMethodsResponse({ ...span, include }));
    case myWinnerRankingV1Operations.getMyWinnerRanking:
      return Response.json(
        boardRankingResponse({
          ...span,
          winnerId: searchParams.get('winnerId'),
          titled: include.includes('title')
        })
      );
    case myResultAuctionsV1Operations.listMyResultAuctions: {
      const { result, compare, method, q, cursor } = Object.fromEntries(searchParams);
      return Response.json(
        auctionsResponse({
          ...span,
          result: result ?? null,
          compare: compare ?? null,
          method: VALUE_METHODS.find((entry) => entry === method) ?? 'selected',
          q: q ?? '',
          cursor: cursor ?? null,
          ids: searchParams.getAll('ids'),
          counts: include.includes('counts'),
          titled: include.includes('title')
        })
      );
    }
  }
}
