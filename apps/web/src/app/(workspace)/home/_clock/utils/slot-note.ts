/** @module 책임: 시각 하나를 부르는 이름과 그 제목 옆에 설 한마디를 정한다. 다른 날이면 날짜, 마감 전이면 마감까지, 개찰 전이면 개찰까지 남은 시간, 개찰했으면 결과다. */
import { compareInstants, instantMilliseconds } from '@/shared/lib/instant-clock';
import { leftMinutesText } from '@/shared/lib/left-text';
import { formatCount } from '@/shared/lib/number-format';

import { dayTitle, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import type { HourSlot } from './day-board';
import type { LineNotice } from './day-notices';

/** 아직 지나지 않은 시각이다. 이른 것부터다. */
function upcoming(instants: readonly (string | null)[], now: number): readonly string[] {
  return instants
    .filter((instant) => instant !== null)
    .filter((instant) => instantMilliseconds(instant) > now)
    .toSorted(compareInstants);
}

/** 아직 지나지 않은 가장 이른 시각까지 남은 시간이다. 모두 지났거나 모르면 null이다. */
function soonest(instants: readonly (string | null)[], now: number): string | null {
  const [first] = upcoming(instants, now);
  return first === undefined ? null : leftMinutesText(instantMilliseconds(first) - now);
}

/** 남은 개찰 가운데 가장 이른 것까지의 시간이다: `18분 뒤 개찰`. 모두 개찰했으면 null이다. */
function openingNote(notices: readonly Pick<LineNotice, 'opensAt'>[], now: number): string | null {
  const left = soonest(
    notices.map(({ opensAt }) => opensAt),
    now
  );
  return left === null ? null : `${left} 뒤 개찰`;
}

/**
 * 다이얼에 서지 못한 공고를 모은 묶음의 한마디다. 개찰 시각이 모두 같으면 `18분 뒤 개찰`이고, 섞였으면 한꺼번에 개찰한다고 읽히지 않게 가장 이른 시각만
 * `다음 개찰 15:00`이라고 말한다. 먼저 개찰한 공고도 묶음에 남아 있어 `15:00부터`라고 하지 않는다.
 */
export function othersNote(
  notices: readonly Pick<LineNotice, 'opensAt'>[],
  now: number
): string | null {
  const [first] = upcoming(
    notices.map(({ opensAt }) => opensAt),
    now
  );
  if (first === undefined) return null;
  const isTogether = notices.every(
    ({ opensAt }) => opensAt !== null && compareInstants(opensAt, first) === 0
  );
  return isTogether ? openingNote(notices, now) : `다음 개찰 ${timeText(first)}`;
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
