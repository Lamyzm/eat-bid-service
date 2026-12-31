/** @module 책임: 시각 하나를 부르는 이름과 그 제목 옆에 설 한마디를 정한다. 다른 날이면 날짜, 마감 전이면 마감까지, 개찰 전이면 개찰까지 남은 시간, 개찰했으면 결과다. */
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import { dayTitle, leftMinutesText } from '@/app/(workspace)/home/_utils/kst-text';
import type { HourSlot } from './day-board';
import type { LineNotice } from './day-notices';

/** 아직 지나지 않은 가장 이른 시각까지 남은 시간이다. 모두 지났거나 모르면 null이다. */
function soonest(instants: readonly (string | null)[], now: number): string | null {
  const left = instants
    .flatMap((instant) => (instant === null ? [] : [instantMilliseconds(instant) - now]))
    .filter((milliseconds) => milliseconds > 0);
  return left.length === 0 ? null : leftMinutesText(Math.min(...left));
}

/** 남은 개찰 가운데 가장 이른 것까지의 시간이다: `18분 뒤 개찰`. 모두 개찰했으면 null이다. */
export function openingNote(
  notices: readonly Pick<LineNotice, 'opensAt'>[],
  now: number
): string | null {
  const left = soonest(
    notices.map(({ opensAt }) => opensAt),
    now
  );
  return left === null ? null : `${left} 뒤 개찰`;
}

/** 읽기 도구에 주는 구슬의 이름이다: `10시 3건, 낙찰 1건`. */
export function slotName({ hour, count, note }: Pick<HourSlot, 'hour' | 'count' | 'note'>): string {
  return [`${hour}시 ${formatCount(count)}`, note?.text].filter(Boolean).join(', ');
}

export function slotNote(
  { note, notices }: HourSlot,
  { day, today, now }: { readonly day: string; readonly today: string; readonly now: number }
): string | null {
  if (day !== today) return dayTitle(day);
  if (note === null) {
    const left = soonest(
      notices.map(({ closesAt }) => closesAt),
      now
    );
    return left === null ? null : `${left} 뒤 마감`;
  }
  if (note.kind === 'waiting') return openingNote(notices, now) ?? note.text;
  return note.kind === 'no-win' ? '결과가 나왔어요' : note.text;
}
