/** @module 책임: 계정 query key 계층을 principal·workspace로 격리하고 계정 전환·로그아웃의 개인 캐시 폐기와 사업장 삭제 명령의 정책을 소유한다. */
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import { shouldRetryRead } from '@/shared/lib/request-failure';
import { intakePoll, queryFreshness, queryKeep } from '@/shared/lib/time-policy';

import {
  isBidObservationsBuildChangedError,
  isBidObservationsLineageError
} from './account-resource-error';
import {
  bidObservationsIdentity,
  findMyBidObservationsWith,
  type MyBidObservationsInput
} from './find-my-bid-observations';
import { getCurrentSessionWith } from './get-current-session';
import { listMyBusinessesWith, revokeMyBusinessWith } from './my-businesses';
import { listFilterCombinationsWith } from './filter-combinations';
import { getMyContactPhoneWith, getMyOperatorContactWith } from './contact';
import type { MyNoticeValuesRead } from './notices';
import { getMyReadinessWith } from './readiness';

/**
 * 세션 조회는 principal을 아직 모르는 상태의 답이므로 개인 하위 트리 밖에 둔다. 그 아래의 개인 자료는
 * principal과 workspace를 key에 담아 다른 계정이 같은 URL에서 앞 사람의 응답을 재사용하지 못하게 한다
 * (ADR 0032 §9). key가 같으면 캐시가 같다는 사실이 여기서 유일한 방어다.
 */
export const accountQueryKeys = {
  all: () => ['account'] as const,
  sessionRoot: () => [...accountQueryKeys.all(), 'session'] as const,
  session: (subject: string | null) => [...accountQueryKeys.sessionRoot(), subject] as const,
  privateRoot: () => [...accountQueryKeys.all(), 'private'] as const,
  workspace: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.privateRoot(), principalId, workspaceId] as const,
  businesses: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.workspace(principalId, workspaceId), 'businesses'] as const,
  filterCombinations: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.workspace(principalId, workspaceId), 'filter-combinations'] as const,
  contactPhone: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.workspace(principalId, workspaceId), 'contact-phone'] as const,
  operatorContact: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.workspace(principalId, workspaceId), 'operator-contact'] as const,
  readiness: (principalId: string, workspaceId: string) =>
    [...accountQueryKeys.workspace(principalId, workspaceId), 'readiness'] as const,
  bidObservations: (
    principalId: string,
    workspaceId: string,
    businessId: string,
    organizationId: string,
    buildId: string,
    attempts: string
  ) =>
    [
      ...accountQueryKeys.workspace(principalId, workspaceId),
      'bid-observations',
      businessId,
      organizationId,
      buildId,
      attempts
    ] as const
};

export interface PrivateWorkspaceScope {
  readonly principalId: string;
  readonly workspaceId: string;
}

export function createAccountQueries(request: ContractRequest) {
  return {
    all: accountQueryKeys.all,
    privateRoot: accountQueryKeys.privateRoot,
    sessionRoot: accountQueryKeys.sessionRoot,
    /**
     * 세션 응답은 브라우저가 보낼 쿠키의 주체마다 다른 답이므로 그 주체를 key의 마지막 자리에 담는다.
     * 다른 탭의 로그아웃·로그인으로 주체가 바뀌면 캐시 항목 자체가 달라져, 새 계정의 화면이 이전 계정의
     * 답을 한순간도 읽지 않고 늦게 도착한 이전 계정의 응답도 새 화면에 닿지 못한다. 이 값은 전환 감지
     * marker이며 app principal과 워크스페이스의 권위는 응답 union이 그대로 소유한다(ADR 0032 §9).
     *
     * 주체를 아직 관측하지 못한 동안(`undefined`)에는 묻지 않는다. 그때 받은 답은 어느 주체의 것인지
     * 말할 수 없고, 관측 뒤에 다시 물으면 화면을 열 때마다 세션을 두 번 묻게 된다.
     */
    session(subject: string | null | undefined) {
      return queryOptions({
        queryKey: accountQueryKeys.session(subject ?? null),
        queryFn: ({ signal }) => getCurrentSessionWith(request, { signal }),
        enabled: subject !== undefined
      });
    },
    businesses(scope: PrivateWorkspaceScope) {
      return queryOptions({
        queryKey: accountQueryKeys.businesses(scope.principalId, scope.workspaceId),
        queryFn: ({ signal }) => listMyBusinessesWith(request, { signal })
      });
    },
    /** 인터넷이 끊겨도 기다리지 않고 실패로 끝낸다. 기다리는 동안에는 확인 창을 닫을 수 없다. */
    revokeBusiness() {
      return mutationOptions({
        mutationFn: ({ businessId }: { readonly businessId: string }) =>
          revokeMyBusinessWith(request, { businessId }),
        networkMode: 'always'
      });
    },
    /** 내 계정 전화번호다. 개인 하위 트리 아래라 계정 전환·로그아웃의 폐기가 그대로 적용된다. */
    contactPhone(scope: PrivateWorkspaceScope) {
      return queryOptions({
        queryKey: accountQueryKeys.contactPhone(scope.principalId, scope.workspaceId),
        queryFn: ({ signal }) => getMyContactPhoneWith(request, { signal })
      });
    },
    /**
     * 고객 화면의 연락처·입금 계좌 줄이 읽는 운영자 연락처다. 모든 고객에게 같은 값이지만 로그인한 사람만 읽는
     * endpoint라 개인 하위 트리에 두어 로그아웃 때 함께 버린다.
     */
    /**
     * 내 계정 준비 순서의 이용권·확장 연결 사실이다. 사장님이 eaT 탭에서 패널을 연 뒤 이 탭으로 돌아오면 `연결됨`이 보여야 하므로 탭이
     * 다시 보일 때 다시 읽는다(onboarding spec §1.2). 주기적인 폴링은 하지 않는다.
     */
    readiness(scope: PrivateWorkspaceScope) {
      return queryOptions({
        queryKey: accountQueryKeys.readiness(scope.principalId, scope.workspaceId),
        queryFn: ({ signal }) => getMyReadinessWith(request, { signal }),
        refetchOnWindowFocus: 'always'
      });
    },
    operatorContact(scope: PrivateWorkspaceScope) {
      return queryOptions({
        queryKey: accountQueryKeys.operatorContact(scope.principalId, scope.workspaceId),
        queryFn: ({ signal }) => getMyOperatorContactWith(request, { signal })
      });
    },
    /**
     * 저장된 조합이다. 건수는 여기 없다 — 건수는 지금 화면 조건에 따라 달라지는 파생값이라 조합 목록과
     * 같은 캐시 항목에 두면 조건을 바꿀 때마다 목록까지 함께 버려진다.
     */
    filterCombinations(scope: PrivateWorkspaceScope) {
      return queryOptions({
        queryKey: accountQueryKeys.filterCombinations(scope.principalId, scope.workspaceId),
        queryFn: ({ signal }) => listFilterCombinationsWith(request, { signal })
      });
    },
    /**
     * 개인 하위 트리 아래라 계정 전환·로그아웃의 폐기가 그대로 적용된다. build·회차 집합이 key라 build 전환
     * 뒤 옛 응답을 새 표 위에 겹칠 수 없고, 늦게 도착한 이전 build 응답은 이미 버린 항목에만 닿는다.
     */
    bidObservations(scope: PrivateWorkspaceScope, input: Omit<MyBidObservationsInput, 'signal'>) {
      return queryOptions({
        queryKey: accountQueryKeys.bidObservations(
          scope.principalId,
          scope.workspaceId,
          input.businessId,
          input.organizationId,
          input.buildId,
          bidObservationsIdentity(input.attempts)
        ),
        queryFn: ({ signal }) => findMyBidObservationsWith(request, { ...input, signal }),
        // 전환·계보 오류는 재시도로 풀리지 않는다. 자동 재시도가 복구 안내를 몇 초 늦추면 안 된다. 권한·거절·시간 초과는 공용
        // 정책이 이미 다시 보내지 않고, 계산이 무거워 상류 장애에도 한 번만 다시 읽는다.
        retry: (count, error) =>
          count < 1 &&
          shouldRetryRead(count, error) &&
          !isBidObservationsBuildChangedError(error) &&
          !isBidObservationsLineageError(error)
      });
    }
  };
}

/**
 * 로그아웃에서 부른다. 진행 중인 요청을 먼저 끊지 않으면 이미 떠난 계정의 응답이 도착해 캐시를 다시
 * 채운다. 세션 답도 함께 버린다. 남겨 두면 provider 상태가 화면에 닿기까지 이전 계정의 이름과
 * 워크스페이스가 계속 보이고, 그 사이의 새로고침 한 번이 남의 화면이 된다.
 */
export async function discardAccountCache(client: QueryClient): Promise<void> {
  const queryKey = accountQueryKeys.all();
  await client.cancelQueries({ queryKey });
  client.removeQueries({ queryKey });
}

/**
 * 전환 뒤 현재 주체의 답만 남긴다. 이전 주체의 세션 요청이 아직 떠 있으면 끊고, 이미 받은 답은 버려
 * 다음 전환에서 그 항목이 다시 읽히지 않게 한다.
 */
export async function discardOtherSubjects(
  client: QueryClient,
  subject: string | null
): Promise<void> {
  const queryKey = accountQueryKeys.sessionRoot();
  const predicate = (query: { readonly queryKey: readonly unknown[] }) =>
    query.queryKey[2] !== subject;
  await client.cancelQueries({ queryKey, predicate });
  client.removeQueries({ queryKey, predicate });
}

/**
 * 같은 브라우저에서 계정이 바뀌었을 때 이전 principal의 개인 캐시만 버린다. 새 계정의 화면이 앞 사람의
 * 사업장 주소나 번호를 한순간도 보여 주지 않게 하는 것이 이 함수의 목적이다.
 */
export async function discardOtherPrincipals(
  client: QueryClient,
  principalId: string | null
): Promise<void> {
  const queryKey = accountQueryKeys.privateRoot();
  const predicate = (query: { readonly queryKey: readonly unknown[] }) =>
    query.queryKey[2] !== principalId;
  await client.cancelQueries({ queryKey, predicate });
  client.removeQueries({ queryKey, predicate });
}

/**
 * 명단 대기 화면이 명단 도착을 알아채는 다시 읽기 주기다. 명단은 수집이 들여오므로 수집 칸과 같은 주기보다 자주 물어도 새 답이 없다.
 * 쿼리 정책은 이 파일이 소유하므로(query-policy-owner) 공고 결과 읽기(`my-auction-queries.ts`)가 여기서 가져다 붙인다.
 */
export const auctionOutcomeWatchPolicy = Object.freeze({ refetchInterval: intakePoll.interval });

/** eaT에서 넣고 이 창으로 돌아온 사람에게 방금 넣은 공고가 보이게 창이 다시 보일 때마다 읽는다. 넣을 공고 읽기(`notice-queries.ts`)가 가져다 붙인다. */
export const returnToWindowPolicy = Object.freeze({ refetchOnWindowFocus: 'always' as const });

function hasUnopenedValue(read: MyNoticeValuesRead | undefined): boolean {
  return (
    read?.kind === 'values' &&
    read.response.rows.some(({ businesses }) =>
      businesses.some(({ cell }) => cell.state === 'not-opened')
    )
  );
}

/**
 * 공고 상세나 확장에서 공고를 열면 값이 정해진다(ADR 0142). 열지 않은 공고가 남은 목록으로 돌아왔을 때 방금 정해진 값이 보이게 바로 다시 읽는다. 넣을 공고의 값
 * 읽기(`notice-queries.ts`)가 가져다 붙인다.
 */
export const unopenedValuePolicy = Object.freeze({
  staleTime: ({ state }: { readonly state: { readonly data: MyNoticeValuesRead | undefined } }) =>
    hasUnopenedValue(state.data) ? queryFreshness.unopenedValue : queryFreshness.standard
});

/** 개찰 하루의 내 값도 그림과 함께 있다가 함께 바뀐다. 새 결과를 누를 때만 다시 읽는다(PDR-0040 결정 7). `my-opening-day-queries.ts`가 가져다 붙인다. */
export const openingDayPolicy = Object.freeze({
  staleTime: queryFreshness.openingDay,
  gcTime: queryKeep.openingDay
});
