/** @module 책임: 오늘 마감하는 시각 곁에 남은 시간을 적는다. 분마다 이 글만 다시 그린다. */
'use client';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { leftMinutesText } from '@/shared/lib/left-text';
import { useServerNow } from '@/shared/lib/use-server-now';

export function LeftNote({ closesAt, asOf }: { readonly closesAt: string; readonly asOf: string }) {
  const left = instantMilliseconds(closesAt) - useServerNow(asOf, 'minute');
  // `3분 뒤`는 붙어 다닌다. 좁은 열에서는 `1시간`과 `3분 뒤`로 꺾인다.
  return <span>{left <= 0 ? '마감 지남' : `${leftMinutesText(left)}\u00a0뒤`}</span>;
}
