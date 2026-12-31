/**
 * @module 책임: 하루의 공고를 마감 시각마다 구슬로 묶고, 그 하루가 어느 때인지(결과가 없음, 결과가 들어오는 중, 모두 개찰함, 남은 마감 없음)와 다음에 올 마감이나 개찰을
 * 정한다. 아직 마감하지 않은 구슬의 수를 더하면 `오늘 넣을 공고`의 수다(PDR-0046 결정 1).
 */
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import { RESULT_LABEL, type NoticeResult } from '@/app/(workspace)/home/_utils/notices';
import { hourOf, type DayNotice } from './day-notices';
import type { DayOpenings } from './day-openings';

/** 이미 마감한 시각, 다음으로 마감할 시각, 그 뒤의 시각이다. */
export type HourState = 'past' | 'next' | 'ahead';

/** 마감이 지난 시각에 내가 넣은 공고의 지금이다. */
export interface HourNote {
  readonly kind: 'won' | 'waiting' | 'roster-pending' | 'unknown' | 'no-win';
  readonly text: string;
}

export interface HourSlot {
  readonly hour: number;
  readonly count: number;
  readonly state: HourState;
  /** 구슬 아래의 한마디다. 마감하지 않은 시각은 null이다. */
  readonly note: HourNote | null;
  /** 읽은 공고다. 공고가 아주 많은 날에는 `count`보다 적을 수 있다. */
  readonly notices: readonly DayNotice[];
}

/** 하루를 세는 데 드는 재료다. */
export interface DayCount {
  readonly day: string;
  readonly notices: readonly DayNotice[];
  /** 그날 마감하는, 아직 넣을 수 있는 공고 수다. 넣을 공고 화면에서 그날을 골랐을 때의 수와 같다. */
  readonly openCount: number;
  /** 목록을 끝까지 읽지 못했을 때 서버가 센, 아직 지나지 않은 시각마다의 수(0~23시)와 하한율 88% 공고 수다. 끝까지 읽었으면 null이다. */
  readonly hourCounts: readonly number[] | null;
  readonly floor88Count: number | null;
}

/**
 * 낙찰이 있으면 그 수부터 말한다. 시각 전체를 한마디로 말하는 것은 모든 공고가 그럴 때뿐이다. 섞였으면 더 나아간 쪽의 수를 말한다: 결과가 나온 공고, 명단을 기다리는
 * 공고 차례다. `결과 나옴`은 칸 오른쪽의 줄과 같은 셈이라 낙찰 표시가 없는 공고도 센다. 모두 나왔는데 그런 공고가 있으면 `낙찰 없음`이라고 하지 않는다.
 */
function noteOf(notices: readonly DayNotice[]): HourNote {
  const results = notices.map(({ result }) => result?.result ?? null);
  const countOf = (wanted: NoticeResult | null) =>
    results.filter((result) => result === wanted).length;
  const won = countOf('won');
  if (won > 0) return { kind: 'won', text: `낙찰 ${formatCount(won)}` };
  const waiting = countOf(null);
  const pending = countOf('roster-pending');
  const resulted = results.length - waiting - pending;
  if (waiting + pending > 0) {
    const kind = waiting > 0 ? 'waiting' : 'roster-pending';
    if (resulted > 0) return { kind, text: `결과 나옴 ${formatCount(resulted)}` };
    if (pending === 0) return { kind, text: '개찰 전' };
    return { kind, text: partOf(RESULT_LABEL['roster-pending'], pending, results.length) };
  }
  const unknown = countOf('unknown');
  return unknown === 0
    ? { kind: 'no-win', text: '낙찰 없음' }
    : { kind: 'unknown', text: partOf(RESULT_LABEL.unknown, unknown, results.length) };
}

/** 모두 그러면 이름만, 일부만 그러면 몇 건인지까지 말한다. */
const partOf = (name: string, count: number, all: number) =>
  count === all ? name : `${name} ${formatCount(count)}`;

/** 공고가 있는 시각만 이른 차례로 준다. */
export function hourSlots({
  notices,
  hourCounts
}: Pick<DayCount, 'notices' | 'hourCounts'>): readonly HourSlot[] {
  const listed = new Map<number, DayNotice[]>();
  for (const notice of notices) {
    const hour = hourOf(notice.closesAt);
    listed.set(hour, [...(listed.get(hour) ?? []), notice]);
  }
  const counted = hourCounts?.flatMap((count, hour) => (count > 0 ? [hour] : [])) ?? [];
  const hours = [...new Set([...listed.keys(), ...counted])]
    .toSorted((left, right) => left - right)
    .map((hour) => {
      const inHour = listed.get(hour) ?? [];
      const count = hourCounts?.[hour] ?? 0;
      return {
        hour,
        count: count > 0 ? count : inHour.length,
        notices: inHour,
        isOpen: count > 0 || inHour.some(({ isOpen }) => isOpen)
      };
    });
  const next = hours.find(({ isOpen }) => isOpen)?.hour;
  return hours.map(({ isOpen, ...slot }) => ({
    ...slot,
    state: !isOpen ? 'past' : slot.hour === next ? 'next' : 'ahead',
    note: isOpen ? null : noteOf(slot.notices)
  }));
}

/** 지금 기다리는 시각이다: 다음으로 마감할 시각, 모두 마감했으면 개찰을 기다리는 첫 시각이다. 둘 다 없으면 null이다. */
export function awaitedHour(slots: readonly HourSlot[]): number | null {
  const slot =
    slots.find(({ state }) => state === 'next') ??
    slots.find(({ note }) => note?.kind === 'waiting');
  return slot?.hour ?? null;
}

/** 다음에 올 마감이나 개찰이다. */
export interface NextStop {
  readonly kind: 'closing' | 'opening';
  readonly day: string;
  readonly hour: number;
  /** 몇 분인지까지 아는 시각이다. 다음 마감일은 시각별 수만 알아 null이다. */
  readonly at: string | null;
  /** 그 시각의 공고 수다. */
  readonly count: number;
}

function firstStop(
  kind: NextStop['kind'],
  day: string,
  instants: readonly string[]
): NextStop | null {
  const [at] = instants;
  if (at === undefined) return null;
  const first = instantMilliseconds(at);
  return {
    kind,
    day,
    hour: hourOf(at),
    at,
    count: instants.filter((instant) => instantMilliseconds(instant) === first).length
  };
}

/** 오늘 남은 첫 마감이고, 마감이 모두 지났으면 내가 넣은 공고의 첫 개찰이다. 둘 다 없으면 null이다. */
export function nextStopOf(
  { day, notices }: Pick<DayCount, 'day' | 'notices'>,
  { waiting }: DayOpenings
): NextStop | null {
  const closings = notices.flatMap(({ isOpen, closesAt }) => (isOpen ? [closesAt] : []));
  return firstStop('closing', day, closings) ?? firstStop('opening', day, waiting);
}

/** 시각별 수만 아는 날의 첫 마감이다. 마감하는 공고가 없으면 null이다. */
export function firstClosingOf(day: string, hourCounts: readonly number[]): NextStop | null {
  const hour = hourCounts.findIndex((count) => count > 0);
  const count = hourCounts[hour];
  return count === undefined ? null : { kind: 'closing', day, hour, at: null, count };
}

/**
 * 하루가 어느 때인가다. 때마다 앞에 세울 숫자가 다르다.
 * - `before`: 넣을 공고가 있고 오늘 개찰한 내 공고는 없다.
 * - `mid`: 넣을 공고나 오늘 개찰을 기다리는 내 공고가 있고, 넣을 공고가 있으면 개찰한 내 공고도 있다.
 * - `late`: 넣을 공고가 없고 오늘 개찰하는 내 공고가 모두 개찰했다.
 * - `off`: 넣을 공고도 오늘 개찰하는 내 공고도 없다. 오늘 마감한 공고가 없어 다음 마감일을 보이는 판도 이 때로 친다.
 */
export type DayPhase = 'before' | 'mid' | 'late' | 'off';

export function dayPhase(
  { openCount }: Pick<DayCount, 'openCount'>,
  { results, waiting }: DayOpenings
): DayPhase {
  if (openCount > 0) return results.length > 0 ? 'mid' : 'before';
  if (waiting.length > 0) return 'mid';
  return results.length > 0 ? 'late' : 'off';
}

/** 오늘 다음으로 마감하는 공고가 있는 첫날이다. 없으면 null이다. */
export function nextClosingDay(
  days: readonly { readonly day: string; readonly count: number }[],
  today: string
): string | null {
  return days.find(({ day, count }) => day > today && count > 0)?.day ?? null;
}
