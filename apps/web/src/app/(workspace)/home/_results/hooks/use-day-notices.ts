/** @module 책임: 고른 날의 공고를 준다. 홈 응답에 그날 줄이 다 있으면 그것을 쓰고, 지난달이거나 줄이 잘렸으면 장부에서 하루만 읽는다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useMemo } from 'react';

import { myHomeQueries } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { OpenedNotice } from '@/app/(workspace)/home/_utils/notices';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { noticesInHome, noticesInLedger } from '../utils/result-days';

export function useDayNotices(
  home: MyHomeV2Response,
  day: string
): ReadState<readonly OpenedNotice[]> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const listed = useMemo(() => noticesInHome(home, day), [home, day]);
  const options = myHomeQueries.day(scope, picked, day);
  const query = useQuery({
    ...options,
    queryFn: listed === null ? options.queryFn : skipToken
  });
  const read = query.data;
  const loaded = useMemo(() => (read?.kind === 'day' ? noticesInLedger(read.rows) : null), [read]);
  const notices = listed ?? loaded;
  if (notices !== null) return { kind: 'ready', value: notices, refreshing: false };
  if (query.isError || read !== undefined)
    return { kind: 'failed', retry: () => void query.refetch() };
  return { kind: 'pending' };
}
