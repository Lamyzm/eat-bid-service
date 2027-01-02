/**
 * @module 책임: 운영자 업체 검색·고객 목록·연락 기록(고객·업체)·사업장 지역·함께 넣은 고객·업체 한 곳·수집 관제 query key와 queryOptions를
 * 소유한다(#251·#384·#482·#576·#695·#707·#712). 값 배정 순서(#1395)와 지역·품목 자리(#1600)도 여기서 읽는다. 사업장 삭제 명령의 정책도 둔다(#1683).
 */
import {
  infiniteQueryOptions,
  keepPreviousData,
  mutationOptions,
  queryOptions
} from '@tanstack/react-query';

import { operatorCallPoll, queryFreshness } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorAccountSeatsWith, listOperatorSeatsWith } from './account-seats';
import { getOperatorBusinessAreasWith } from './business-areas';
import { getCollectionBoardWith, getCollectionSourceWith } from './collection-monitor';
import { pollIntervalOf } from './collection-poll-interval';
import {
  getOperatorCustomerChangesWith,
  listOperatorCustomersWith,
  revokeOperatorCustomerBusinessWith,
  type OperatorCustomerListInput
} from './customers';
import { getOperatorFirmListWith } from './firm-list';
import { getOperatorFirmPhonesWith } from './firm-phones';
import { getOperatorFirmWith } from './firm-sales';
import { searchOperatorFirmsWith } from './firms';
import {
  getOperatorNotesWith,
  listOperatorCustomerNoteMatchesWith,
  type OperatorNoteTarget
} from './notes';
import {
  getOperatorFirmSharedCustomersWith,
  getOperatorSharedCustomersWith,
  listOperatorFirmSharedAttemptsWith,
  listOperatorSharedAttemptsWith,
  type OperatorSharedAttemptsSource
} from './shared-customers';
import { addOperatorTrialBusinessWith } from './trial-account';
import {
  FIRST_VALUE_ORDER_PAGE,
  NEXT_VALUE_ORDER_LIMIT,
  getOperatorValueOrderBoardWith,
  listOperatorValueOrderNoticesWith,
  type OperatorValueOrderBoardInput,
  type OperatorValueOrderNoticesInput,
  type OperatorValueOrderPage
} from './value-orders';

/**
 * 검색 결과는 계정마다 다르지 않은 업체 관측이라 principal 하위 트리에 두지 않는다. 운영자가 아니면 서버가 403을 내고 화면에
 * 검색 칸 자체가 없다. 검색어는 걷은 문자열 그대로 key의 마지막 자리다 — 앞뒤 공백만 다른 두 질문을 같은 답으로 본다.
 *
 * 고객 목록은 운영 명령(발급·연장·취소·해지) 뒤에 통째로 무효화한다. 줄 하나의 이용권이 바뀌면 칩 수와 정렬 자리가 함께 바뀐다.
 */
export const operatorQueryKeys = {
  all: () => ['operator'] as const,
  firmSearch: (q: string) => [...operatorQueryKeys.all(), 'firm-search', q] as const,
  customers: () => [...operatorQueryKeys.all(), 'customers'] as const,
  customerList: (input: OperatorCustomerListInput) =>
    [...operatorQueryKeys.customers(), 'list', input] as const,
  // 고객 갈래 아래에 둔다. 이용권 명령·사업장 삭제 뒤 고객 갈래를 통째로 무효화하면 변경 기록도 함께 다시 읽는다.
  customerChanges: (workspaceId: string) =>
    [...operatorQueryKeys.customers(), 'changes', workspaceId] as const,
  // 연락 기록 판과 오른쪽 칸의 마지막 연락·다시 연락할 날이 이 캐시를 나눈다(#695). 남기기·숨기기는 응답 판으로 이 key를 바로 채운다.
  customerNotes: (workspaceId: string) =>
    [...operatorQueryKeys.customers(), 'notes', workspaceId] as const,
  // 고객 목록 줄의 기록 조각이다. 목록과 같이 고객 갈래 아래에 두어 고객 갈래를 무효화하면 함께 다시 읽는다.
  customerNoteMatchesAll: () => [...operatorQueryKeys.customers(), 'note-matches'] as const,
  customerNoteMatches: (q: string) => [...operatorQueryKeys.customerNoteMatchesAll(), q] as const,
  // 함께 넣은 고객은 고객 갈래 아래에 둔다. 사업장 삭제·이용권 명령으로 고객 갈래를 무효화하면 세는 고객과 사업장이 바뀌므로 함께 다시 읽는다.
  customerShared: (workspaceId: string) =>
    [...operatorQueryKeys.customers(), 'shared', workspaceId] as const,
  customerSharedAttempts: (
    workspaceId: string,
    registeredBusinessId: string,
    counterpartWorkspaceId: string
  ) =>
    [
      ...operatorQueryKeys.customerShared(workspaceId),
      'attempts',
      registeredBusinessId,
      counterpartWorkspaceId
    ] as const,
  // 업체 한 곳 화면의 판들이다(#712). 업체 갈래 하나 아래 두어, `영업 안 함`을 켜 다시 연락할 날이 비면 연락 기록 판도 함께 다시 읽는다.
  firms: () => [...operatorQueryKeys.all(), 'firms'] as const,
  // 업체 한 곳의 명령이 업체 갈래를 무효화할 때마다 전국 목록을 다시 받지 않게 따로 둔다. 목록은 화면에 들어올 때 다시 읽는다.
  firmList: () => [...operatorQueryKeys.all(), 'firm-list'] as const,
  firmBoard: (supplierPartyId: string) => [...operatorQueryKeys.firms(), supplierPartyId] as const,
  firm: (supplierPartyId: string) =>
    [...operatorQueryKeys.firmBoard(supplierPartyId), 'board'] as const,
  firmNotes: (supplierPartyId: string) =>
    [...operatorQueryKeys.firmBoard(supplierPartyId), 'notes'] as const,
  // 출처마다 적은 전화번호다. 번호 칸의 쓰기는 응답으로 이 key를 바로 채운다(#1685).
  firmPhones: (supplierPartyId: string) =>
    [...operatorQueryKeys.firmBoard(supplierPartyId), 'phones'] as const,
  firmShared: (supplierPartyId: string) =>
    [...operatorQueryKeys.firmBoard(supplierPartyId), 'shared'] as const,
  firmSharedAttempts: (supplierPartyId: string, counterpartWorkspaceId: string) =>
    [...operatorQueryKeys.firmShared(supplierPartyId), 'attempts', counterpartWorkspaceId] as const,
  /** 함께 넣은 공고 창의 key다. 고객 사업장은 고객 갈래, 업체는 업체 갈래 아래 둔다. */
  sharedAttempts: (
    source: OperatorSharedAttemptsSource,
    counterpartWorkspaceId: string
  ): readonly string[] =>
    source.kind === 'business'
      ? operatorQueryKeys.customerSharedAttempts(
          source.workspaceId,
          source.registeredBusinessId,
          counterpartWorkspaceId
        )
      : operatorQueryKeys.firmSharedAttempts(source.supplierPartyId, counterpartWorkspaceId),
  /** 연락 기록 판의 key다. 고객 기록은 고객 갈래, 업체 기록은 업체 갈래에 둔다. */
  notes: (target: OperatorNoteTarget) =>
    target.kind === 'customer'
      ? operatorQueryKeys.customerNotes(target.workspaceId)
      : operatorQueryKeys.firmNotes(target.supplierPartyId),
  // 지역을 바꾸면 그 고객의 사업장 지역 판을 다시 읽는다. 할 일의 지역 정할 사업장은 서버 화면이라 다시 열 때 읽는다.
  businessAreas: () => [...operatorQueryKeys.all(), 'business-areas'] as const,
  customerBusinessAreas: (workspaceId: string) =>
    [...operatorQueryKeys.businessAreas(), 'customer', workspaceId] as const,
  // 자리에 넣거나 빼면 자리 화면과 그 고객의 `맡은 지역`이 함께 바뀐다. 한 갈래 아래 두어 통째로 무효화한다.
  seats: () => [...operatorQueryKeys.all(), 'seats'] as const,
  seatBoard: () => [...operatorQueryKeys.seats(), 'board'] as const,
  customerSeats: (workspaceId: string) =>
    [...operatorQueryKeys.seats(), 'customer', workspaceId] as const,
  // 수집 관제는 원장의 관측이라 무효화할 명령이 없다. 다시 읽기는 아래 queryOptions의 폴링 주기가 정한다.
  collection: () => [...operatorQueryKeys.all(), 'collection'] as const,
  collectionBoard: () => [...operatorQueryKeys.collection(), 'board'] as const,
  collectionSource: (collectionSourceId: string) =>
    [...operatorQueryKeys.collection(), 'source', collectionSourceId] as const,
  valueOrders: () => [...operatorQueryKeys.all(), 'value-orders'] as const,
  valueOrderBoard: (input: OperatorValueOrderBoardInput) =>
    [...operatorQueryKeys.valueOrders(), 'board', input] as const,
  valueOrderNotices: (input: OperatorValueOrderNoticesInput) =>
    [...operatorQueryKeys.valueOrders(), 'notices', input] as const
};

export function createOperatorQueries(request: ContractRequest) {
  return {
    firmSearch(q: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.firmSearch(q),
        queryFn: ({ signal }) => searchOperatorFirmsWith(request, { q, signal }),
        staleTime: queryFreshness.firmSearch
      });
    },
    customerList(input: OperatorCustomerListInput) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerList(input),
        queryFn: ({ signal }) => listOperatorCustomersWith(request, { ...input, signal })
      });
    },
    customerChanges(workspaceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerChanges(workspaceId),
        queryFn: ({ signal }) => getOperatorCustomerChangesWith(request, { workspaceId, signal })
      });
    },
    /** 인터넷이 끊겨도 기다리지 않고 실패로 끝낸다. 기다리는 동안에는 확인 창을 닫을 수 없다. */
    revokeCustomerBusiness(workspaceId: string, registeredBusinessId: string) {
      return mutationOptions({
        mutationFn: () =>
          revokeOperatorCustomerBusinessWith(request, { workspaceId, registeredBusinessId }),
        networkMode: 'always'
      });
    },
    /** 체험 계정에 사업자번호를 넣는다. 인터넷이 끊겨도 기다리지 않고 실패로 끝낸다. 기다리는 동안에는 단추가 풀리지 않는다. */
    addTrialBusiness(workspaceId: string) {
      return mutationOptions({
        mutationFn: (businessNumber: string) =>
          addOperatorTrialBusinessWith(request, { workspaceId, businessNumber }),
        networkMode: 'always'
      });
    },
    notes(target: OperatorNoteTarget) {
      return queryOptions({
        queryKey: operatorQueryKeys.notes(target),
        queryFn: ({ signal }) => getOperatorNotesWith(request, { target, signal })
      });
    },
    firm(supplierPartyId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.firm(supplierPartyId),
        queryFn: ({ signal }) => getOperatorFirmWith(request, { supplierPartyId, signal }),
        staleTime: queryFreshness.operatorFirm
      });
    },
    firmPhones(supplierPartyId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.firmPhones(supplierPartyId),
        queryFn: ({ signal }) => getOperatorFirmPhonesWith(request, { supplierPartyId, signal }),
        staleTime: queryFreshness.operatorFirm,
        // 다른 운영자가 지우거나 바꾼 번호로 전화하지 않게 통화 목록과 같은 주기로 다시 읽는다.
        refetchInterval: operatorCallPoll.interval
      });
    },
    firmShared(supplierPartyId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.firmShared(supplierPartyId),
        queryFn: ({ signal }) =>
          getOperatorFirmSharedCustomersWith(request, { supplierPartyId, signal }),
        staleTime: queryFreshness.operatorFirm
      });
    },
    customerNoteMatches(q: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerNoteMatches(q),
        queryFn: ({ signal }) => listOperatorCustomerNoteMatchesWith(request, { q, signal })
      });
    },
    customerShared(workspaceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerShared(workspaceId),
        queryFn: ({ signal }) => getOperatorSharedCustomersWith(request, { workspaceId, signal })
      });
    },
    sharedAttempts(source: OperatorSharedAttemptsSource, counterpartWorkspaceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.sharedAttempts(source, counterpartWorkspaceId),
        queryFn: ({ signal }) =>
          source.kind === 'business'
            ? listOperatorSharedAttemptsWith(request, { ...source, counterpartWorkspaceId, signal })
            : listOperatorFirmSharedAttemptsWith(request, {
                supplierPartyId: source.supplierPartyId,
                counterpartWorkspaceId,
                signal
              })
      });
    },
    customerBusinessAreas(workspaceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerBusinessAreas(workspaceId),
        queryFn: ({ signal }) => getOperatorBusinessAreasWith(request, { workspaceId, signal })
      });
    },
    firmList() {
      return queryOptions({
        queryKey: operatorQueryKeys.firmList(),
        queryFn: ({ signal }) => getOperatorFirmListWith(request, { signal }),
        // 업체 화면에서 `전화하지 않을 업체`로 정하고 돌아오면 그 업체가 목록에서 빠져 있어야 한다.
        staleTime: queryFreshness.operatorFirm,
        // 전국 업체를 한 번에 싣는 큰 답이고 수는 밤에 한 번 바뀐다. 창을 오갈 때마다 다시 받지 않는다.
        refetchOnWindowFocus: false
      });
    },
    seatBoard() {
      return queryOptions({
        queryKey: operatorQueryKeys.seatBoard(),
        queryFn: ({ signal }) => listOperatorSeatsWith(request, { signal })
      });
    },
    customerSeats(workspaceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.customerSeats(workspaceId),
        queryFn: ({ signal }) => getOperatorAccountSeatsWith(request, { workspaceId, signal })
      });
    },
    collectionBoard() {
      return queryOptions({
        queryKey: operatorQueryKeys.collectionBoard(),
        queryFn: ({ signal }) => getCollectionBoardWith(request, { signal }),
        // 원장 관측이라 밀어 줄 신호가 없어 다시 읽는다. 읽을 권한이 없으면 다시 물어도 같은 답이라 멈춘다.
        refetchInterval: (query) => {
          const read = query.state.data;
          return read?.kind === 'board' ? pollIntervalOf(read.response.sources) : false;
        }
      });
    },
    collectionSource(collectionSourceId: string) {
      return queryOptions({
        queryKey: operatorQueryKeys.collectionSource(collectionSourceId),
        queryFn: ({ signal }) => getCollectionSourceWith(request, { collectionSourceId, signal }),
        refetchInterval: (query) => {
          const read = query.state.data;
          return read?.kind === 'source' ? pollIntervalOf([read.response.summary]) : false;
        }
      });
    },
    valueOrderBoard(input: OperatorValueOrderBoardInput) {
      return queryOptions({
        queryKey: operatorQueryKeys.valueOrderBoard(input),
        queryFn: ({ signal }) => getOperatorValueOrderBoardWith(request, { ...input, signal }),
        // 달이나 지역을 바꾸는 동안 앞 표를 그대로 두어 아래가 비었다 차지 않게 한다.
        placeholderData: keepPreviousData
      });
    },
    valueOrderNotices(input: OperatorValueOrderNoticesInput) {
      return infiniteQueryOptions({
        queryKey: operatorQueryKeys.valueOrderNotices(input),
        queryFn: ({ pageParam, signal }) =>
          listOperatorValueOrderNoticesWith(request, { ...input, ...pageParam, signal }),
        initialPageParam: FIRST_VALUE_ORDER_PAGE,
        getNextPageParam: (last, _pages, lastPage): OperatorValueOrderPage | null => {
          if (last.kind !== 'notices') return null;
          const offset = lastPage.offset + last.response.notices.length;
          return last.response.notices.length > 0 && offset < last.response.total
            ? { offset, limit: NEXT_VALUE_ORDER_LIMIT }
            : null;
        },
        placeholderData: keepPreviousData
      });
    }
  };
}
