/**
 * @module 책임: 하루를 읽은 답에서 넣을 공고를 세고, 오늘이 어느 때인지와 다음 마감일을 어디까지 읽을지 정한다. 서버의 첫 읽기와 브라우저가 이 함수로 같은 날을 묻는다.
 */
import type { OpenAuction } from '@/api/auctions';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { homeBeat } from '@/shared/lib/time-policy';

import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import { dayPhase, type DayCount, type DayPhase } from './day-board';
import { dayNotices, type DayNoticesInput } from './day-notices';
import { dayOpenings, type DayOpenings } from './day-openings';
import { hourOfNow } from './hour-line';

/** 하루의 요약이다. */
export interface DaySummary {
  readonly day: string;
  /** 그날 마감하는 공고를 마감 시각마다 센 수(0~23시)다. */
  readonly closingHours: readonly number[];
  readonly floor88Count: number;
}

/** 하루의 요약과, 그날 다음으로 마감하는 날이다. */
export interface DayAhead {
  readonly summary: DaySummary;
  readonly nextDay: string | null;
  /** 이 수를 센 공고 build다. */
  readonly built: BuiltRead;
}

/** 하루의 공고 목록이다. */
export interface DayList {
  readonly notices: readonly OpenAuction[];
  readonly isComplete: boolean;
}

/** 목록을 읽은 답이다. 요약과 따로 읽으므로 어느 공고 build의 것인지 함께 싣는다. */
export interface DayListRead extends DayList {
  readonly built: BuiltRead;
}

export type Facts = Pick<DayNoticesInput, 'entered' | 'states'>;

/** 하루를 읽은 답 한 벌이다. 공고까지 묻지 않은 날은 `listed`가 null이다. */
export interface DayReads {
  readonly ahead: DayAhead;
  readonly listed: (DayListRead & Facts) | null;
}

/** 오늘 개찰하는 내 공고다. 오늘 개찰이 없는 응답은 앞으로의 개찰을 실으므로 날을 견준다. */
function openingsOf({ openingDay, today }: MyHomeV2Response, now: number): DayOpenings {
  return dayOpenings(
    openingDay.kind === 'rows' && openingDay.day === today ? openingDay.rows : [],
    now
  );
}

/** 하루를 센다. 내가 넣고 마감한 공고는 오늘만 있다. */
export function countDay(
  { closingToday = [], today }: Pick<MyHomeV2Response, 'closingToday' | 'today'>,
  { day, closingHours, floor88Count }: DaySummary,
  { notices: listed, isComplete, entered, states }: DayList & Facts,
  now: number
): DayCount {
  // 요약을 읽은 뒤 지나간 시각은 이미 마감했다. 자정을 넘겨 어제가 된 날은 모두 지났다.
  const nowHour = day < kstDateTextOf(now) ? 24 : Math.floor(hourOfNow(day, now) ?? 0);
  const hourCounts = isComplete
    ? null
    : closingHours.map((count, hour) => (hour < nowHour ? 0 : count));
  const notices = dayNotices({
    now,
    entered,
    states,
    listed,
    rows: day === today ? closingToday : [],
    countedHours: hourCounts?.flatMap((count, hour) => (count > 0 ? [hour] : [])) ?? []
  });
  return {
    day,
    notices,
    openCount:
      hourCounts?.reduce((sum, count) => sum + count, 0) ??
      notices.filter(({ isOpen }) => isOpen).length,
    hourCounts,
    floor88Count: isComplete ? null : floor88Count
  };
}

/** 오늘을 센 것이다. */
export interface TodayCount {
  readonly count: DayCount;
  readonly openings: DayOpenings;
  readonly phase: DayPhase;
}

export function countToday(
  home: MyHomeV2Response,
  summary: DaySummary,
  listed: DayList & Facts,
  now: number
): TodayCount {
  const count = countDay(home, summary, listed, now);
  const openings = openingsOf(home, now);
  return { count, openings, phase: dayPhase(count, openings) };
}

/** 하루가 곧 끝나는가다. 남은 마감과 내 공고의 개찰이 모두 곧 지난다. */
function isEnding({ count, openings }: TodayCount, now: number): boolean {
  const closings = count.notices.flatMap(({ isOpen, closesAt }) => (isOpen ? [closesAt] : []));
  return (
    // 읽지 못한 공고가 남았으면 언제 끝날지 모른다.
    closings.length === count.openCount &&
    [...closings, ...openings.waiting].every(
      (instant) => instantMilliseconds(instant) - now <= homeBeat.readAhead
    )
  );
}

/** 다음 마감일에서 읽을 것이다. */
export interface NextDayNeed {
  /** 내 공고가 있는 날은 끝나면 오늘의 결과를 보이므로 다음 날의 공고까지는 읽지 않는다. */
  readonly reads: 'summary' | 'notices';
  /** 지금 보일 것인가다. 아니면 오늘이 끝날 때를 위해 미리 읽는 것이라 기다리지 않는다. */
  readonly isShown: boolean;
}

/** 오늘이 끝났거나 곧 끝나면 다음 마감일을 읽는다. 화면을 켜 둔 채 하루가 끝날 때 그제야 읽지 않게 한다. 아직 아니면 null이다. */
export function nextDayNeed(today: TodayCount, now: number): NextDayNeed | null {
  if (!isEnding(today, now)) return null;
  const { phase } = today;
  return {
    reads: phase === 'before' || phase === 'off' ? 'notices' : 'summary',
    isShown: phase === 'late' || phase === 'off'
  };
}
