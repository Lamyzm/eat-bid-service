/**
 * @module 책임: 개찰일 목록과 내가 넣은 개찰일 목록을 함께 읽어 화면이 고를 상태 하나로 바꾼다. 개찰일 목록이 없으면 어느 날을 열지 정할 수 없어 실패이고, 내
 * 목록만 못 읽었으면 넣은 기록이 없는 것처럼 연다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myOpeningDayQueries } from '@/api/account';
import { openingDayQueries, type OpeningDaysV1Response } from '@/api/opening-days';

import type { DayCounts } from '../_utils/area-rules';
import type { DatesView } from '../_utils/day-choice';
import { useLast } from './use-last';
import { useOpeningsScope } from './use-openings-scope';
import { useOpeningsSearch } from './use-openings-search';

export interface OpeningLists {
  readonly dates: DatesView;
  readonly myDays: readonly DayCounts[];
  /** 사업장을 막 바꿔 내 목록이 아직 앞 사업장의 것이다. */
  readonly myDaysArePrevious: boolean;
}

export type OpeningListsRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly lists: OpeningLists };

const NO_DAYS: readonly DayCounts[] = [];

export function useOpeningLists(): OpeningListsRead {
  const { owner } = useOpeningsScope();
  const { search } = useOpeningsSearch();
  const listed = useQuery(openingDayQueries.list());
  // 오래 떠나 있어 목록이 지워졌거나 다시 읽다 실패해도, 보던 그림과 고른 공고는 앞 목록으로 그대로 선다.
  const response = useLast(listed.data);
  const mine = useQuery(myOpeningDayQueries.list(owner, search.biz));
  const dates = useMemo(() => (response === undefined ? null : datesOf(response)), [response]);
  if (dates === null)
    return listed.isError
      ? { kind: 'failed', retry: () => void listed.refetch() }
      : { kind: 'pending' };
  if (mine.isPending) return { kind: 'pending' };
  return {
    kind: 'ready',
    lists: {
      dates,
      myDays: mine.data?.kind === 'days' ? mine.data.response.days : NO_DAYS,
      myDaysArePrevious: mine.isPlaceholderData
    }
  };
}

function datesOf({ from, days, regions }: OpeningDaysV1Response): DatesView {
  return {
    from,
    days,
    sidos: regions.flatMap(({ codeValueId, label }) =>
      label === null ? [] : [{ id: codeValueId, name: label }]
    )
  };
}
