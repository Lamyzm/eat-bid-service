/**
 * @module 책임: 결과 `내 공고`의 첫 읽기(고른 조건의 장부 첫 쪽·오늘 띠가 읽는 이번 달 장부·등록 사업장)를 주입받아 실행하고, 권한 없음·
 * 조회 실패·사업장 없음·장부를 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 까닭은 RSC 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 까닭은
 * 상태마다 사용자가 할 일이 달라서다. 읽은 응답은 그대로 실어 화면이 같은 query key로 브라우저 캐시에 넘긴다(`HydrationBoundary`).
 */
import type {
  MyAuctionLedgerV1Response,
  MyBusinessesV1Response
} from '@eatbid/contracts/api/v1/me';

import type { MyLedgerConditions, MyLedgerRead } from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';

import { isTodayConditions, todayConditionsOf } from './_utils/results-search';

export interface MyResultsFirstReads {
  readonly ledger: MyAuctionLedgerV1Response;
  /** 오늘 띠가 읽는 이번 달·결과 조건 없는 장부다. 고른 조건이 바로 그것이면 `ledger`와 같은 응답이라 null이다. */
  readonly today: MyAuctionLedgerV1Response | null;
  readonly businesses: MyBusinessesV1Response | null;
}

export type MyResultsView =
  | { readonly kind: 'ready'; readonly reads: MyResultsFirstReads }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

export interface MyResultsDependencies {
  readonly conditions: MyLedgerConditions;
  readonly readLedger: (conditions: MyLedgerConditions) => Promise<MyLedgerRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
}

export async function loadMyResults(dependencies: MyResultsDependencies): Promise<MyResultsView> {
  const { conditions } = dependencies;
  try {
    const businesses = dependencies
      .readBusinesses()
      .catch((): MyBusinessesRead => ({ kind: 'unread' }));
    const today = isTodayConditions(conditions)
      ? null
      : dependencies.readLedger(todayConditionsOf(conditions)).catch(() => null);
    const read = await dependencies.readLedger(conditions);
    if (read.kind === 'forbidden') return { kind: 'forbidden' };
    const listed = await businesses;
    if (listed.kind === 'businesses' && listed.response.businesses.length === 0)
      return { kind: 'no-business' };
    if (read.response.businesses.length === 0) return { kind: 'no-business' };
    // 띠를 못 읽어도 목록은 그린다. 띠는 브라우저가 다시 읽는다.
    const todayRead = await today;
    return {
      kind: 'ready',
      reads: {
        ledger: read.response,
        today: todayRead?.kind === 'ledger' ? todayRead.response : null,
        businesses: listed.kind === 'businesses' ? listed.response : null
      }
    };
  } catch {
    return { kind: 'failed' };
  }
}
