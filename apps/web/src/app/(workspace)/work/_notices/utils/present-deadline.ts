/** @module 책임: 카드 왼쪽에 크게 세울 마감 — 오늘이면 남은 시간, 다른 날이면 날 — 과 마감·개찰 시각의 한 줄을 정한다. */
import type { OpenAuction } from '@/api/auctions';
import { instantMilliseconds, kstDateDays } from '@/shared/lib/instant-clock';

import { kstDayOf, shortDay, timeText } from '@/app/(workspace)/work/_utils/day-text';
import { UNKNOWN } from '@/app/(workspace)/work/_utils/present-notices';

export interface Deadline {
  readonly title: string;
  readonly main:
    | { readonly kind: 'left'; readonly closesAt: string }
    | { readonly kind: 'word'; readonly text: string };
  /** `10:00 마감`, `11:00 개찰` */
  readonly note: readonly string[];
  /** 마감이 지났다. 넣을 데가 없어 복사를 두지 않는다. */
  readonly isOver: boolean;
}

function openText(opensAt: string | null | undefined, closeDay: string | null, today: string) {
  if (opensAt === null || opensAt === undefined) return `개찰 시각 ${UNKNOWN}`;
  const day = kstDayOf(opensAt);
  return `${day === closeDay ? '' : `${shortDay(day, today)} `}${timeText(opensAt)} 개찰`;
}

/** @param now 분마다 바뀌는 서버 시각이다. */
export function presentDeadline(
  { closesAt, opensAt }: Pick<OpenAuction, 'closesAt' | 'opensAt'>,
  today: string,
  now: number
): Deadline {
  if (closesAt === null)
    return {
      title: '마감',
      main: { kind: 'word', text: UNKNOWN },
      note: [openText(opensAt, null, today)],
      isOver: false
    };
  const day = kstDayOf(closesAt);
  const note = [`${timeText(closesAt)} 마감`, openText(opensAt, day, today)];
  if (instantMilliseconds(closesAt) <= now)
    return { title: '마감 시각', main: { kind: 'word', text: '지남' }, note, isOver: true };
  if (day === today)
    return { title: '마감까지', main: { kind: 'left', closesAt }, note, isOver: false };
  const isTomorrow = kstDateDays(day) - kstDateDays(today) === 1;
  return {
    title: '마감',
    main: { kind: 'word', text: isTomorrow ? '내일' : shortDay(day, today) },
    note,
    isOver: false
  };
}
