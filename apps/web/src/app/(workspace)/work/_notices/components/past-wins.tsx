/** @module 책임: 이 학교에서 지난 1년 동안 같은 하한율로 낙찰된 값과 이 공고의 사업장마다의 값을 한 그림에 세운다. 물을 수 없거나 기록이 없으면 그 까닭을 적는다. */
'use client';

import { useMemo } from 'react';

import { PlacePlot } from '@/entities/value-place/components/place-plot';
import { placeRounds } from '@/entities/value-place/utils/place-plot';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { usePastRounds } from '../hooks/use-school-record';
import type { OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import { lineKey, ownMarks, pastNotices } from '../utils/past-notices';
import { UNKNOWN_FLOOR, UNKNOWN_SCHOOL } from '../utils/record-words';

const NO_LINES: readonly OwnLine[] = [];

export function PastWins({
  organizationId,
  floorRate,
  lines,
  standing
}: {
  readonly organizationId: string | null;
  readonly floorRate: string | null;
  /** 학교의 기록을 아직 바꾸지 않았거나 값을 읽지 못했으면 null이다. 앞 학교의 그림에 새 공고의 값을 찍지 않는다. */
  readonly lines: readonly OwnLine[] | null;
  readonly standing: OwnLine | undefined;
}) {
  const state = usePastRounds(organizationId, floorRate);
  const response = state.kind === 'ready' ? state.value : null;
  const rounds = useMemo(
    () => (response === null ? [] : placeRounds(pastNotices(response))),
    [response]
  );
  const marks = useMemo(() => ownMarks(lines ?? NO_LINES), [lines]);
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='min-h-40 w-full flex-1' />;
    case 'failed':
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject='지난 낙찰값' onRetry={state.retry} />
        </div>
      );
    case 'ready':
      if (state.value === null)
        return (
          <p data-slot='card-note'>
            {organizationId !== null && floorRate === null ? UNKNOWN_FLOOR : UNKNOWN_SCHOOL}
          </p>
        );
      return rounds.length === 0 ? (
        <p data-slot='card-note'>최근 1년 동안 하한율이 같은 공고의 낙찰 기록이 없어요</p>
      ) : (
        <PlacePlot
          rounds={rounds}
          marks={marks}
          standingKey={lines === null || standing === undefined ? null : lineKey(standing)}
        />
      );
  }
}
