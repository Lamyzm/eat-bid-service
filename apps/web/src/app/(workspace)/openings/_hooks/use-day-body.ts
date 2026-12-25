/**
 * @module 책임: 고른 날의 본문과 내 값을 함께 받고, 화면이 그릴 짝 하나로 붙들어 준다. 새 날을 받는 동안에는 앞 그림을 두고 `waiting`으로 알린다. 같은 날을 다시
 * 읽다 실패하면 이미 그린 그림을 그대로 둔다(PDR-0040 `상태별 화면`).
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

import { myOpeningDayQueries } from '@/api/account';
import { openingDayQueries } from '@/api/opening-days';

import { isSameRead, nextBody, type DayBody } from '../_utils/day-body';
import type { DayChoice } from '../_utils/day-choice';
import { useOpeningsScope } from './use-openings-scope';

export type DayBodyRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly body: DayBody;
      /** 고른 날이나 새 결과를 받는 중이라 앞 그림을 보이고 있다. */
      readonly waiting: boolean;
    };

export function useDayBody({ day, sido, readSido }: Pick<DayChoice, 'day' | 'sido' | 'readSido'>): {
  readonly read: DayBodyRead;
  /** 본문과 내 값을 다시 받는다. 둘 다 받았으면 참이다. */
  readonly reread: () => Promise<boolean>;
} {
  const { owner } = useOpeningsScope();
  const router = useRouter();
  const opening = useQuery(openingDayQueries.day({ day, sido: readSido }));
  const mine = useQuery(myOpeningDayQueries.day(owner, day));
  const { refetch: rereadOpening } = opening;
  const { refetch: rereadMine } = mine;
  const reread = useCallback(async () => {
    const results = await Promise.all([rereadOpening(), rereadMine()]);
    return results.every(({ isError }) => !isError);
  }, [rereadOpening, rereadMine]);

  const latest =
    opening.data !== undefined && mine.data?.kind === 'day'
      ? { day, readSido, sido, opening: opening.data, mine: mine.data.response }
      : null;
  const settled = !opening.isFetching && !mine.isFetching;
  const [shown, setShown] = useState<DayBody | null>(null);
  const body = nextBody(shown, latest, settled);
  if (body !== shown) setShown(body);

  // 화면을 연 뒤 사업장이 계정에서 빠졌다. 서버 화면을 다시 받아야 무엇을 볼 수 있는지 안다.
  if (mine.data?.kind === 'forbidden')
    return { read: { kind: 'failed', retry: () => router.refresh() }, reread };
  const drawn = body !== null && isSameRead(body, { day, readSido });
  if (latest === null && !drawn && (opening.isError || mine.isError))
    return { read: { kind: 'failed', retry: () => void reread() }, reread };
  if (body === null) return { read: { kind: 'pending' }, reread };
  return { read: { kind: 'ready', body, waiting: !settled || !drawn }, reread };
}
