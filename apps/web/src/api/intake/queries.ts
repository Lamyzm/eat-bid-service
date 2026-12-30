/**
 * @module 책임: 수집 표지와 홈 전국 칸의 query key와 queryOptions(표지는 보일 때만 30초마다)를 소유한다(ADR 0121·0129,
 * web redesign 02 §2.2·05 §5.5).
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { intakeFeedGroupRows } from '@eatbid/contracts/api/v1/intake';

import { intakePoll, queryFreshness, queryKeep } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getIntakeMarksWith } from './get-intake-status';
import {
  getIntakeRegionCountsWith,
  listIntakeFeedGroupWith,
  listIntakeFeedWith,
  type IntakeFeedGroupInput,
  type IntakeFeedInput
} from './read-national-board';
import { rankTodayWinnersWith } from './read-today-winners';

const ALL_SIDOS = 'all';

/** 계정과 무관한 공개 사실이라 개인 하위 트리 밖에 둔다. 홈·결과·넣을 공고가 같은 key를 나눠 읽는다. */
export const intakeQueryKeys = {
  all: () => ['intake'] as const,
  /** 홈의 전국 칸이다. */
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
 * 말하므로, 표지보다 뒤처졌을 때 화면이 그 조회만 다시 부른다(ADR 0129 결정 4, ADR 0140).
 */
export function createIntakeQueries(request: ContractRequest) {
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
