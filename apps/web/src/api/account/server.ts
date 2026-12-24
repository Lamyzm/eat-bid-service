/**
 * @module 책임: RSC가 요청 쿠키로 읽는 세션·등록 사업자 조회를 요청 범위 안에서 한 번만 수행하고,
 * 브라우저 캐시가 그 답을 이어받을 query key까지 같은 자리에서 내준다.
 */
import 'server-only';

import type {
  MyAuctionBidValuesV1Response,
  MyBusinessesV1Response,
  MyFilterCombinationCountsV1Response,
  MyFilterCombinationsV1Response
} from '@eatbid/contracts/api/v1/me';
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';
import type { AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import { cache } from 'react';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { privateServerHeavyRequest } from '../_transport/private-server-request.server';
import { getCurrentSessionWith } from './get-current-session';
import { getMyBidBoardWith, type MyBidBoardInput, type MyBidBoardRead } from './get-my-bid-board';
import {
  getBusinessAuctionLedgerWith,
  type BusinessAuctionLedgerInput,
  type BusinessAuctionLedgerRead
} from './get-business-auction-ledger';
import {
  getMyAreaRecordWith,
  getMyAreasOverviewWith,
  type MyAreaRecordRead,
  type MyAreasOverviewRead
} from './my-areas';
import {
  getBusinessBidValueWith,
  type BusinessBidValueInput,
  type BusinessBidValueRead
} from './get-business-bid-value';
import {
  getOrganizationAuctionLedgerWith,
  type OrganizationAuctionLedgerInput
} from './get-organization-auction-ledger';
import { homeServerReadsWith } from './home-reads';
import { noticeServerReadsWith } from './notices';
import { listMyBusinessesWith } from './my-businesses';
import {
  accountBoardReadsWith,
  readMyReadinessWith,
  type MyReadinessRead
} from './readiness-reads';
import {
  getMyAuctionBidValuesWith,
  getMyAuctionOutcomeWith,
  type MyAuctionOutcomeRead
} from './my-auction';
import {
  countFilterCombinationsWith,
  listFilterCombinationsWith,
  type FilterCombinationCountsInput
} from './filter-combinations';
import { isAccountDependencyUnavailableError } from './account-resource-error';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';
import {
  getMyLedgerWith,
  listMyAreaAwardsWith,
  type MyAreaAwardsRead,
  type MyLedgerConditions,
  type MyLedgerRead
} from './my-results';
import {
  getWorkBoardWith,
  getWorkFacetsWith,
  type WorkBoardConditions,
  type WorkBoardRead,
  type WorkFacetsRead
} from './work-board';

/**
 * 세션 의존 조회에는 `use cache`를 두지 않는다. 이 응답은 쿠키마다 다르고 캐시 경계 안에서는 쿠키를
 * 읽을 수조차 없다(ADR 0028 §4, ADR 0032 §1). 요청 하나 안에서 여러 컴포넌트가 같은 답을 필요로 하면
 * `React.cache`로 요청 범위 안에서만 공유한다.
 */
export type CurrentSessionRead =
  | { readonly kind: 'session'; readonly response: CurrentSessionV1Response }
  | { readonly kind: 'auth-unavailable' };

/**
 * 인증 의존성이 없는 배포는 예외가 아니라 화면이 말해야 하는 상태다. 여기서 던지면 진입 화면이
 * "로그인하면 된다"가 아니라 error 경계를 렌더한다.
 *
 * 요청 범위 memo를 두는 이유는 같은 요청 안에 이 답을 필요로 하는 자리가 둘 이상이기 때문이다. 업무
 * layout은 게이트 판정에, 계정 슬롯은 브라우저에 넘길 첫 값에 같은 답을 쓴다. memo가 없으면 화면 하나를
 * 여는 데 세션 계약 조회가 그 자리 수만큼 늘어난다.
 */
export const getCurrentSessionFromServer = cache(
  async function getCurrentSessionFromServer(): Promise<CurrentSessionRead> {
    try {
      return {
        kind: 'session',
        response: await getCurrentSessionWith(privateServerRequest, { includeOperator: true })
      };
    } catch (error) {
      if (isAccountDependencyUnavailableError(error)) return { kind: 'auth-unavailable' };
      throw error;
    }
  }
);

/**
 * 목록을 읽지 못한 것과 등록이 하나도 없는 것은 사용자가 할 일이 다르다. 실패를 빈 목록으로 바꾸면
 * 화면이 "아직 등록한 사업자가 없습니다"라고 거짓말한다. 서버가 못 읽었으면 넘길 값이 없다고만 말하고
 * 복구는 브라우저의 같은 조회가 자기 실패 상태로 안내한다. 403은 못 읽은 것이 아니라 이 계정으로는 볼 수 없는 것이라 따로
 * 돌려준다 — 다시 시도가 아니라 다른 계정으로 들어가는 것이 할 일이다.
 */
export type MyBusinessesRead =
  | { readonly kind: 'businesses'; readonly response: MyBusinessesV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unread' };

export const listMyBusinessesFromServer = cache(
  async function listMyBusinessesFromServer(): Promise<MyBusinessesRead> {
    try {
      return { kind: 'businesses', response: await listMyBusinessesWith(privateServerRequest) };
    } catch (error) {
      if (privateServerRequest.isProblem(error) && error.status === 403)
        return { kind: 'forbidden' };
      return { kind: 'unread' };
    }
  }
);

/** 이용권 문(업무 게이트·위 머리)과 준비 순서가 한 요청에서 함께 읽으므로 요청 범위 memo다. 못 읽음은 이용권 없음이 아니다(readiness-reads.ts). */
export const getMyReadinessFromServer = cache(() => readMyReadinessWith(privateServerRequest));

/** 내 계정 준비 순서 세 답을 첫 페인트 전에 읽어 브라우저 캐시 자리와 함께 내준다. */
export async function accountBoardServerReads(scope: PrivateWorkspaceScope) {
  return await accountBoardReadsWith(privateServerRequest, getMyReadinessFromServer(), scope);
}
export type { MyReadinessRead };

/**
 * 조합 건수는 못 읽어도 화면이 서야 한다. 조합은 탐색을 빠르게 하는 기둥이지 목록의 전제가 아니므로,
 * 못 읽으면 기둥만 비우고 목록은 그대로 낸다. 실패를 0건으로 바꾸지 않는 이유는 그러면 화면이 "저장한
 * 조합에 공고가 없다"고 거짓말하기 때문이다.
 */
export type FilterCombinationCountsRead =
  | { readonly kind: 'counts'; readonly response: MyFilterCombinationCountsV1Response }
  | { readonly kind: 'unread' };

export type FilterCombinationsRead =
  | { readonly kind: 'combinations'; readonly response: MyFilterCombinationsV1Response }
  | { readonly kind: 'unread' };

export async function listFilterCombinationsFromServer(): Promise<FilterCombinationsRead> {
  try {
    return {
      kind: 'combinations',
      response: await listFilterCombinationsWith(privateServerRequest)
    };
  } catch {
    return { kind: 'unread' };
  }
}

export async function countFilterCombinationsFromServer(
  input: FilterCombinationCountsInput
): Promise<FilterCombinationCountsRead> {
  try {
    return {
      kind: 'counts',
      response: await countFilterCombinationsWith(privateServerRequest, input)
    };
  } catch {
    return { kind: 'unread' };
  }
}

/**
 * 오늘 투찰 한 장이다. 운영자 권한과 사업장 지역이 사람마다 달라 `use cache`를 쓰지 않는다. 권한 없음은 결과 값
 * `forbidden`이고, 그 밖의 실패는 그대로 던져 화면의 실패 갈래가 다룬다(추천 투찰가 조회와 같은 이유).
 *
 * 공고마다 추천 금액을 다시 계산해 첫 진입이 3초를 넘는다(2026-11-14 운영 3,284ms). 3초 예산이면 정상 응답을 잘라
 * 화면 전체가 실패가 되므로 복기와 같은 무거운 조회 예산을 쓴다(EAT-378).
 */
export async function getMyBidBoardFromServer(
  input: Omit<MyBidBoardInput, 'signal'>
): Promise<MyBidBoardRead> {
  return await getMyBidBoardWith(privateServerHeavyRequest, input);
}
export type { MyBidBoardRead };

/**
 * 사업장 하나의 공고 장부다. 12달 창이면 한 사업장에 천 줄을 넘길 수 있어 복기와 같은 무거운 조회 예산을 쓴다.
 * 사라진 사업장은 `not-found`이고 그 밖의 실패는 던져 화면의 실패 갈래가 다룬다.
 */
export async function getBusinessAuctionLedgerFromServer(
  input: Omit<BusinessAuctionLedgerInput, 'signal'>
): Promise<BusinessAuctionLedgerRead> {
  return await getBusinessAuctionLedgerWith(privateServerHeavyRequest, input);
}
export type { BusinessAuctionLedgerRead };

/** 심화 분석 내 지역 목록이다. 계정 사업장의 참가제한지역 합집합마다 미리 센 요약 한 줄이라 가볍다. */
export async function getMyAreasOverviewFromServer(input: {
  readonly period: AwardPointPeriod;
}): Promise<MyAreasOverviewRead> {
  return await getMyAreasOverviewWith(privateServerRequest, input);
}

/** 지역 하나의 내 사업장 성적이다. 넣은 공고마다 한 줄을 실어 와 분포 그림의 넣은 자리 점이 된다. */
export async function getMyAreaRecordFromServer(
  input: Omit<Parameters<typeof getMyAreaRecordWith>[1], 'signal'>
): Promise<MyAreaRecordRead> {
  return await getMyAreaRecordWith(privateServerRequest, input);
}
export type { MyAreaRecordRead, MyAreasOverviewRead };

/**
 * 기관 하나의 지난 12달 장부다. 공고 상세가 사업장마다 결과 화면과 같은 줄을 읽는다(#314). 사업장 수만큼 줄이 곱해져 무거운 조회 예산을 쓴다.
 */
export async function getOrganizationAuctionLedgerFromServer(
  input: Omit<OrganizationAuctionLedgerInput, 'signal'>
): Promise<BusinessAuctionLedgerRead> {
  return await getOrganizationAuctionLedgerWith(privateServerHeavyRequest, input);
}

/** 개찰 전 공고 하나의 사업장 값이다. 확장과 같은 조회라 같은 숫자가 나온다. 권한 없음·사라진 사업장은 결과 값이다. */
export async function getBusinessBidValueFromServer(
  input: Omit<BusinessBidValueInput, 'signal'>
): Promise<BusinessBidValueRead> {
  return await getBusinessBidValueWith(privateServerRequest, input);
}
export type { BusinessBidValueRead };

/**
 * 공고 하나에 계정의 사업장마다 값 칸이다(공고 상세 오른쪽 칸). 사업장 하나씩 묻던 길을 한 번에 묻는다. 열린 공고가 아니면 `not-open`이다.
 */
export async function getMyAuctionBidValuesFromServer(input: {
  readonly auctionId: string;
}): Promise<MyAuctionBidValuesV1Response> {
  return await getMyAuctionBidValuesWith(privateServerRequest, input);
}

/** 공고 하나에 계정의 사업장마다 결과다. 개찰 전·명단 대기도 그 상태로 오고, 없는 공고만 결과 값 `not-found`다. */
export async function getMyAuctionOutcomeFromServer(input: {
  readonly auctionId: string;
}): Promise<MyAuctionOutcomeRead> {
  return await getMyAuctionOutcomeWith(privateServerRequest, input);
}

export type { MyAuctionOutcomeRead };
export { myAuctionQueryKeys } from './my-auction-queries';

/**
 * 서버가 읽은 목록을 브라우저 캐시의 어느 자리에 놓을지는 조회를 소유한 query factory가 정한다. 여기서
 * key를 새로 적으면 등록·주소 변경 뒤의 무효화가 다른 자리를 지우게 되어 화면이 옛 목록에 머문다.
 */
export function myBusinessesCacheKey(scope: PrivateWorkspaceScope): readonly unknown[] {
  return accountQueryKeys.businesses(scope.principalId, scope.workspaceId);
}

/**
 * 넣을 공고 조건 목록이다. 사업장마다 값 칸을 고르므로 첫 진입이 무겁다 — 복기와 같은 무거운 조회 예산을 쓴다. 남의 사업장은 `forbidden`이고
 * 그 밖의 실패는 던져 화면의 실패 갈래가 다룬다.
 */
export async function getWorkBoardFromServer(
  conditions: WorkBoardConditions
): Promise<WorkBoardRead> {
  return await getWorkBoardWith(privateServerHeavyRequest, { conditions });
}

/** 조건 판의 칸마다 걸리는 공고 수다. 못 읽어도 목록은 그린다 — 판의 숫자만 비운다. */
export async function getWorkFacetsFromServer(
  conditions: WorkBoardConditions
): Promise<WorkFacetsRead> {
  return await getWorkFacetsWith(privateServerRequest, { conditions });
}

export type { WorkBoardConditions, WorkBoardRead, WorkFacetsRead };
export { workBoardQueryKeys } from './work-board-queries';

/** 결과 화면 `내 공고` 첫 쪽이다. 계정 사업장 전부의 한 달 장부라 무거운 읽기 길을 쓴다. */
export async function getMyLedgerFromServer(conditions: MyLedgerConditions): Promise<MyLedgerRead> {
  return await getMyLedgerWith(privateServerHeavyRequest, { conditions });
}

/** 결과 화면 `내 지역 다른 공고` 첫 쪽이다. */
export async function listMyAreaAwardsFromServer(
  businessIds: readonly string[]
): Promise<MyAreaAwardsRead> {
  return await listMyAreaAwardsWith(privateServerHeavyRequest, { businessIds });
}
export type { MyAreaAwardsRead, MyLedgerConditions, MyLedgerRead };
export { myResultsQueryKeys } from './my-results-queries';
/** 사업장 열 곳의 한 달 줄과 열두 달 셈이라 무거운 읽기 길을 쓴다. */
export const { getMyHomeFromServer, getMyWinnerRankingFromServer } =
  homeServerReadsWith(privateServerHeavyRequest);
export { myHomeQueryKeys } from './home-queries';
/** 넣을 공고의 목록과 건수가 이 답(최근 넣은 지역)을 기다려 첫 화면에서 가장 먼저 읽는다. */
export const { listMyRecentBidAreasFromServer } = noticeServerReadsWith(privateServerRequest);
export { myNoticeQueryKeys } from './notice-queries';
