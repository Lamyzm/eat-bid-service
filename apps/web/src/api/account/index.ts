/** @module 책임: browser consumer가 쓰는 세션·등록 사업자 조회와 command, TanStack Query 공개 표면을 제공한다. */
import type {
  MyBidObservationsV1Response,
  MyBusinessRevocationV1Response,
  MyBusinessesV1Response,
  MyBusinessV1Response,
  MyFilterCombinationV1Response,
  AccountInitializationV1Response
} from '@eatbid/contracts/api/v1/me';
import type { MyContactPhoneV1Response } from '@eatbid/contracts/api/v1/me';
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';

import { browserRequest } from '../_transport/browser-request';
import { findMyBidObservationsWith, type MyBidObservationsInput } from './find-my-bid-observations';
import { getCurrentSessionWith } from './get-current-session';
import { initializeCurrentAccountWith } from './initialize-account';
import {
  clearMyBusinessLocationWith,
  listMyBusinessesWith,
  registerMyBusinessWith,
  revokeMyBusinessWith,
  setMyBusinessLocationWith
} from './my-businesses';
import {
  deleteFilterCombinationWith,
  saveFilterCombinationWith,
  type SaveFilterCombinationInput
} from './filter-combinations';
import { createAccountQueries } from './queries';
import { putMyContactPhoneWith } from './contact';
import { createMyAuctionQueries } from './my-auction-queries';
import { createMyOrganizationQueries } from './my-organization-queries';
import { createMyResultsQueries } from './my-results-queries';
import { markMyResultsSeenWith } from './home';
import { createMyHomeQueries } from './home-queries';
import { createMyNoticeQueries } from './notice-queries';
import { createWorkBoardQueries } from './work-board-queries';
import { createResultBoardQueries } from './result-board-queries';
import { createMyOpeningDayQueries } from './my-opening-day-queries';

export type { AccountLabel, CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';
export type {
  BidObservationAttemptKey,
  MyAttemptBidObservation,
  MyBidObservationsV1Response,
  MyBidSubmission,
  MyBusinessesV1Response,
  MyBusinessV1Response,
  MyContactPhoneV1Response,
  MyFilterCombinationsV1Response,
  MyOperatorContactV1Response,
  MyReadinessBusiness,
  MyReadinessPass,
  MyReadinessV1Response,
  OperatorContact,
  BankAccount,
  MyFilterCombinationV1Response,
  RegisteredBusiness,
  RegisteredBusinessLocation
} from '@eatbid/contracts/api/v1/me';
export type { MyBidBoardInput, MyBidBoardRead } from './get-my-bid-board';
export type { WorkBoardConditions, WorkBoardRead } from './work-board';
export type { MyAreaAwardsRead } from './my-results';
export type { MyBidObservationsInput } from './find-my-bid-observations';
export type { MyHomeRead, MyValueMethodWinsRead, MyWinnerRankingRead } from './home';
export type {
  ResultAuctionFilter,
  ResultAuctionsRead,
  ResultPeriodsRead,
  ResultScope,
  ResultSpan
} from './result-board';
export { resultBoardQueryKeys, type ResultAuctionList } from './result-board-queries';
export type {
  MyBidHistoryRead,
  MyEnteredAuctionsRead,
  MyNoticeValuesRead,
  MyNoticeValueStatesRead
} from './notices';
export { knownNoticeValues, myNoticeQueryKeys } from './notice-queries';
export type { MyOpeningDayRead, MyOpeningDaysRead } from './my-opening-days';
export { myOpeningDayQueryKeys } from './my-opening-day-queries';
export { myResultsQueryKeys } from './my-results-queries';
export { myHomeQueryKeys, myResultsSeenHere } from './home-queries';
export type { MyAuctionOutcomeRead } from './my-auction';
export type { MyOrganizationBidsV1Response } from './my-organization-queries';
export type { MyAuctionModelValuesRead } from './my-auction-model-values';
export type {
  FilterCombinationCountsInput,
  SaveFilterCombinationInput
} from './filter-combinations';
export type { PrivateWorkspaceScope } from './queries';
export { discardAccountCache, discardOtherPrincipals, discardOtherSubjects } from './queries';
export {
  isAccountDependencyUnavailableError,
  isAccountForbiddenError,
  isAccountUnauthenticatedError,
  isBidObservationsBuildChangedError,
  isBidObservationsLineageError,
  isBidObservationsRejectedError,
  isBusinessNumberRejectedError,
  isRegisteredBusinessConflictError,
  isRegisteredBusinessMissingError
} from './account-resource-error';

export function findMyBidObservations(
  input: MyBidObservationsInput
): Promise<MyBidObservationsV1Response> {
  return findMyBidObservationsWith(browserRequest, input);
}

export function getCurrentSession(
  input: {
    readonly signal?: AbortSignal;
  } = {}
): Promise<CurrentSessionV1Response> {
  return getCurrentSessionWith(browserRequest, input);
}

export function initializeCurrentAccount(
  input: {
    readonly signal?: AbortSignal;
  } = {}
): Promise<AccountInitializationV1Response> {
  return initializeCurrentAccountWith(browserRequest, input);
}

export function listMyBusinesses(
  input: {
    readonly signal?: AbortSignal;
  } = {}
): Promise<MyBusinessesV1Response> {
  return listMyBusinessesWith(browserRequest, input);
}

export function registerMyBusiness(input: {
  readonly businessNumber: string;
  readonly signal?: AbortSignal;
}): Promise<MyBusinessV1Response> {
  return registerMyBusinessWith(browserRequest, input);
}

export function setMyBusinessLocation(input: {
  readonly businessId: string;
  readonly addressText: string;
  readonly signal?: AbortSignal;
}): Promise<MyBusinessV1Response> {
  return setMyBusinessLocationWith(browserRequest, input);
}

export function clearMyBusinessLocation(input: {
  readonly businessId: string;
  readonly signal?: AbortSignal;
}): Promise<MyBusinessV1Response> {
  return clearMyBusinessLocationWith(browserRequest, input);
}

export function revokeMyBusiness(input: {
  readonly businessId: string;
  readonly signal?: AbortSignal;
}): Promise<MyBusinessRevocationV1Response> {
  return revokeMyBusinessWith(browserRequest, input);
}

/** null이면 저장된 번호를 지운다. 비워 둔 칸은 호출하지 않는 것으로 표현한다. */
export function putMyContactPhone(input: {
  readonly phoneNumber: string | null;
  readonly signal?: AbortSignal;
}): Promise<MyContactPhoneV1Response> {
  return putMyContactPhoneWith(browserRequest, input);
}

export { phoneNumberInputSchema } from '@eatbid/contracts/api/v1/me';

export const accountQueries = createAccountQueries(browserRequest);

/** 공고 상세의 내 결과다. 명단 대기인 동안 브라우저가 다시 읽어 명단이 들어온 순간을 안다. */
export const myAuctionQueries = createMyAuctionQueries(browserRequest);

/** 학교 하나의 처음 회차부터 내 사업장마다 넣은 값이다. 공고 상세에서 전체 기간을 고를 때 브라우저가 부른다. */
export const myOrganizationQueries = createMyOrganizationQueries(browserRequest);

/** 결과 화면 읽기다. 조건을 바꿀 때·다음 쪽을 펼칠 때·바뀐 줄을 받을 때 브라우저가 부른다. */
export const myResultsQueries = createMyResultsQueries(browserRequest);

/** 홈 펼침판 읽기다. 사업장을 바꿀 때와 칸을 펼칠 때 브라우저가 부른다. */
export const myHomeQueries = createMyHomeQueries(browserRequest);

/** 결과 펼침판 읽기다. 기간·사업장·거름을 바꿀 때와 칸을 펼칠 때 브라우저가 부른다. */
export const resultBoardQueries = createResultBoardQueries(browserRequest);

/** 전국 개찰에서 내가 넣은 날과 내 값이다. 날짜나 사업장을 바꿀 때 브라우저가 부른다. */
export const myOpeningDayQueries = createMyOpeningDayQueries(browserRequest);

/** 넣을 공고 펼침판의 개인 읽기다. 값은 보이는 쪽마다 부른다. */
export const myNoticeQueries = createMyNoticeQueries(browserRequest);

/** 사업장 하나의 지역에 열린 공고다. 공고 상세의 `지역 공고`가 부른다. */
export const workBoardQueries = createWorkBoardQueries(browserRequest);

export function markMyResultsSeen(input: { readonly seenThrough: string }) {
  return markMyResultsSeenWith(browserRequest, input);
}

/**
 * 조합 저장과 삭제다. 상한 초과와 이름 중복은 409로 오며 화면이 둘을 다른 문구로 안내한다 — 둘 다
 * 잘못된 요청이 아니라 지금 저장 상태와의 충돌이라 사용자가 할 일이 다르다.
 */
export function saveFilterCombination(
  input: SaveFilterCombinationInput
): Promise<MyFilterCombinationV1Response> {
  return saveFilterCombinationWith(browserRequest, input);
}

export function deleteFilterCombination(input: {
  readonly filterCombinationId: string;
}): Promise<void> {
  return deleteFilterCombinationWith(browserRequest, input);
}
export { scopeOfSession, type CurrentSessionRead } from './session-scope';
