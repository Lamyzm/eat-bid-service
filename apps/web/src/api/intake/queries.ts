/**
 * @module 책임: 수집 표지·오늘 수집·홈 전국 칸의 query key와 queryOptions(표지는 보일 때만 30초마다, 오늘 수집은 쪽·회차·표지 시점별)를 소유한다
 * (ADR 0121·0129, web redesign 02 §2.2·05 §5.5).
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { intakeFeedGroupRows, type IntakeTodayKind } from '@eatbid/contracts/api/v1/intake';

import { intakePoll, queryFreshness, queryKeep } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getIntakeMarksWith, getIntakeStatusWith } from './get-intake-status';
import { listTodayIntakeWith } from './list-today-intake';
import {
  getIntakeRegionCountsWith,
  listIntakeFeedGroupWith,
  listIntakeFeedWith,
  type IntakeFeedGroupInput,
  type IntakeFeedInput
} from './read-national-board';
import { rankTodayWinnersWith } from './read-today-winners';

const ALL_SIDOS = 'all';

/** 계정과 무관한 공개 사실이라 개인 하위 트리 밖에 둔다. 세 화면(넣을 공고·결과·오늘 수집)이 같은 key 하나를 나눠 읽는다. */
export const intakeQueryKeys = {
  all: () => ['intake'] as const,
  status: () => [...intakeQueryKeys.all(), 'status'] as const,
  today: (kind: IntakeTodayKind, sido: string | null) =>
    [...intakeQueryKeys.all(), 'today', kind, sido ?? ALL_SIDOS] as const,
  todayAt: (kind: IntakeTodayKind, sido: string | null, mark: string) =>
    [...intakeQueryKeys.today(kind, sido), 'at', mark] as const,
  todayRun: (kind: IntakeTodayKind, sido: string | null, runId: string, cursor: string | null) =>
    [...intakeQueryKeys.today(kind, sido), 'run', runId, cursor ?? 'first'] as const,
  /** 홈의 전국 칸이다. 표지는 묻는 칸이 달라 `status`와 key를 나눈다. */
  marks: () => [...intakeQueryKeys.all(), 'marks'] as const,
  regions: () => [...intakeQueryKeys.all(), 'regions'] as const,
  feed: ({ kind, sido, sigungus }: IntakeFeedInput) =>
    [...intakeQueryKeys.all(), 'feed', kind, sido ?? ALL_SIDOS, sigungus] as const,
  feedGroups: () => [...intakeQueryKeys.all(), 'feed-group'] as const,
  feedGroup: ({ kind, sido, sigungus, arrivedAt }: IntakeFeedGroupInput, after: string) =>
    [...intakeQueryKeys.feedGroups(), kind, sido ?? ALL_SIDOS, sigungus, arrivedAt, after] as const,
  winners: () => [...intakeQueryKeys.all(), 'winners'] as const
};

/**
 * 홈의 전국 칸이 읽는 조회다. 표지만 30초마다 읽고 나머지는 스스로 다시 읽지 않는다. 응답이 자기를 만든 build와 담은 결과 수집의 시각을
 * 말하므로, 표지보다 뒤처졌을 때 화면이 그 조회만 다시 부른다(ADR 0129 결정 4, ADR 0139).
 */
function createNationalQueries(request: ContractRequest) {
  return {
    marks() {
      return queryOptions({
        queryKey: intakeQueryKeys.marks(),
        queryFn: ({ signal }) => getIntakeMarksWith(request, { signal }),
        staleTime: queryFreshness.intake,
        refetchInterval: intakePoll.interval,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: 'always'
      });
    },
    regions() {
      return queryOptions({
        queryKey: intakeQueryKeys.regions(),
        queryFn: ({ signal }) => getIntakeRegionCountsWith(request, { signal }),
        staleTime: queryFreshness.intakeToday,
        gcTime: queryKeep.openTile
      });
    },
    /** 들어온 시각이 늦은 묶음부터 쪽마다 잇는다. 조건을 바꾸는 동안 앞 목록을 둔다. 빈 판으로 깜빡이지 않는다. */
    feed(input: IntakeFeedInput) {
      return infiniteQueryOptions({
        queryKey: intakeQueryKeys.feed(input),
        queryFn: ({ pageParam, signal }) =>
          listIntakeFeedWith(request, input, { before: pageParam, signal }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.before,
        placeholderData: keepPreviousData,
        staleTime: queryFreshness.intakeToday,
        gcTime: queryKeep.openTile
      });
    },
    /**
     * 묶음 하나에서 `after`(보이는 마지막 공고의 id) 다음 줄이다. `더 보기`를 눌렀을 때만 읽는다. 응답이 자기 build를 말하지 않으므로 목록이 다시 읽힐 때 함께
     * 다시 읽는다. 그때는 받아 둔 쪽 수만큼 읽어, 펴 둔 줄이 줄지 않는다.
     */
    feedGroup(input: IntakeFeedGroupInput, after: string) {
      return infiniteQueryOptions({
        queryKey: intakeQueryKeys.feedGroup(input, after),
        queryFn: ({ pageParam, signal }) =>
          listIntakeFeedGroupWith(request, input, { after: pageParam, signal }),
        initialPageParam: after,
        getNextPageParam: (last) => {
          const lastRow = last?.rows.at(-1);
          return last === null || last.rows.length < intakeFeedGroupRows
            ? null
            : (lastRow?.auctionAttemptId ?? null);
        },
        placeholderData: keepPreviousData,
        staleTime: queryFreshness.intakeToday,
        gcTime: queryKeep.openTile
      });
    },
    winners() {
      return queryOptions({
        queryKey: intakeQueryKeys.winners(),
        queryFn: ({ signal }) => rankTodayWinnersWith(request, { signal }),
        staleTime: queryFreshness.intakeToday
      });
    }
  };
}

export function createIntakeQueries(request: ContractRequest) {
  return {
    ...createNationalQueries(request),
    /**
     * 탭이 숨으면 멈추고 다시 보이면 곧바로 한 번 읽는다. 신선도는 `time-policy`의 `queryFreshness.intake`(늘 다시 읽음)다.
     */
    status() {
      return queryOptions({
        queryKey: intakeQueryKeys.status(),
        queryFn: ({ signal }) => getIntakeStatusWith(request, { signal }),
        staleTime: queryFreshness.intake,
        refetchInterval: intakePoll.interval,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: 'always'
      });
    },
    /** 오늘 줄을 회차 묶음 순으로 쪽마다 펼친다. 시도를 바꾸는 동안 앞 목록을 둔다 — 빈 판으로 깜빡이면 아래 판이 통째로 밀린다. */
    today(kind: IntakeTodayKind, sido: string | null) {
      return infiniteQueryOptions({
        queryKey: intakeQueryKeys.today(kind, sido),
        queryFn: ({ pageParam, signal }) =>
          listTodayIntakeWith(request, { kind, sido, cursor: pageParam, signal }),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
        placeholderData: keepPreviousData,
        // 줄은 표지가 바뀔 때 `todayAt`이 받아 끼운다. 이 목록을 다시 읽으면 보던 줄이 통째로 갈리므로 스스로 다시 읽지 않는다.
        staleTime: queryFreshness.intakeToday,
        // 거름을 바꿔 떠난 목록은 남기지 않는다. 남기면 돌아올 때 그사이 들어온 줄이 빠진 옛 쪽이 보인다.
        gcTime: queryKeep.intakeTodayList
      });
    },
    /**
     * 표지 시점 `mark`(활성 build와 마지막 발행 회차)의 첫 쪽이다. 같은 시점이면 같은 사실이라 다시 읽지 않고, 시점이 바뀌면 새 key라
     * 한 번 읽는다 — 회차 띠·시도 건수·머리 숫자와 새 줄 받기가 이 한 읽기를 나눠 쓴다.
     */
    todayAt(kind: IntakeTodayKind, sido: string | null, mark: string) {
      return queryOptions({
        queryKey: intakeQueryKeys.todayAt(kind, sido, mark),
        queryFn: ({ signal }) => listTodayIntakeWith(request, { kind, sido, signal }),
        staleTime: queryFreshness.intakeToday
      });
    },
    /** `이 회차 N건`을 누르면 그 회차의 줄을 한 쪽씩 받는다(05 §5.5 성수기). 쪽 키는 앞 쪽 마지막 줄의 공고 id다. */
    todayRunPage(kind: IntakeTodayKind, sido: string | null, runId: string, cursor: string | null) {
      return queryOptions({
        queryKey: intakeQueryKeys.todayRun(kind, sido, runId, cursor),
        queryFn: ({ signal }) =>
          listTodayIntakeWith(request, { kind, sido, runId, cursor, signal }),
        staleTime: queryFreshness.intakeToday
      });
    }
  };
}
