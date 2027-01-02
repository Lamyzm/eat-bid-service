/** @module 책임: 오늘 마감하는 시각 곁에 남은 시간을 적는다. 분마다 이 글만 다시 그린다. */
'use client';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { leftMinutesText } from '@/shared/lib/left-text';
import { useServerNow } from '@/shared/lib/use-server-now';

export function LeftNote({ closesAt, asOf }: { readonly closesAt: string; readonly asOf: string }) {
  const left = instantMilliseconds(closesAt) - useServerNow(asOf, 'minute');
  return <span>{left <= 0 ? '마감 지남' : `${leftMinutesText(left)} 뒤`}</span>;
}
