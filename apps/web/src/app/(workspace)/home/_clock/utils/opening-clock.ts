/**
 * @module 책임: `다음 개찰까지` 칸이 보일 말과 시간대 구슬을 정한다 — 남은 시간, 다음 개찰 시각의 공고 수, 시간대마다 결과가 나왔는지. 응답을 받은 뒤 지금이
 * 개찰 시각을 지나면 서버를 다시 부르지 않고 받은 줄에서 다음 개찰을 고른다.
 */
import type { MyHomeOpeningDayWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { instantMilliseconds, kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';
import { homeBeat } from '@/shared/lib/time-policy';

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { isUnread, type IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { leftMinutesText, relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';

export type OpeningDay = Extract<MyHomeOpeningDayWire, { kind: 'rows' }>;

/** 시간대의 상태다. 모두 결과가 나왔거나, 개찰은 끝났고 결과를 기다리거나, 아직 개찰 전이다. */
export type HourState = 'resulted' | 'awaiting' | 'before';

/** 구슬의 모양이 뜻하는 것이다. 펼친 시계의 범례와 읽기 도구가 같은 말을 쓴다. */
export const HOUR_STATE_LABEL: Readonly<Record<HourState, string>> = {
  resulted: '결과 나옴',
  awaiting: '결과 대기',
  before: '개찰 전'
};

export interface DialHour {
  readonly hour: number;
  readonly count: number;
  readonly state: HourState;
}

/**
 * 칸의 갈래다. 갈래마다 제목과 할 일이 다르다.
 * - `no-business`: 등록한 사업장이 없다.
 * - `opening-day`: 오늘 또는 다음 개찰일에 내 공고가 있다.
 * - `results-only`: 크롬 확장을 연결하지 않아 개찰 전 공고를 모른다.
 * - `no-notices`: 보일 공고가 없다. 넣은 적이 없거나, 확장을 연결했는데 앞으로 개찰할 공고가 없다.
 */
export type ClockView =
  | { readonly kind: 'no-business' }
  | {
      readonly kind: 'no-notices';
      /** 넣은 적이 있는가다. 확장이 보지 못한 투찰은 결과를 읽어야 알므로, 넣은 적이 있으면 결과를 못 읽은 날의 0건을 믿을 수 없다. */
      readonly hasEntered: boolean;
    }
  | { readonly kind: 'results-only'; readonly openingDay: OpeningDay | null }
  | { readonly kind: 'opening-day'; readonly openingDay: OpeningDay };

/**
 * 확장을 연결하지 않은 계정이 보는 하루다. 결과가 나온 공고만 남긴다 — 명단을 기다리는 공고까지 구슬에 세면 `오늘 나온 결과`와 수가 어긋난다. 하나도 없으면
 * null이다.
 */
function resultedOnly(openingDay: OpeningDay): OpeningDay | null {
  if (openingDay.resulted === 0) return null;
  return {
    ...openingDay,
    auctionCount: openingDay.resulted,
    rosterPending: 0,
    beforeOpening: 0,
    hours: openingDay.hours.flatMap((entry) =>
      entry.resulted === 0
        ? []
        : [{ ...entry, auctionCount: entry.resulted, rosterPending: 0, beforeOpening: 0 }]
    ),
    rows: openingDay.rows.filter(
      ({ state }) => state.kind === 'opened' && state.result !== 'roster-pending'
    )
  };
}

export function clockView(home: MyHomeV2Response): ClockView {
  if (home.businesses.length === 0) return { kind: 'no-business' };
  const openingDay = home.openingDay.kind === 'rows' ? home.openingDay : null;
  const connected = home.businesses.some((business) => business.extensionConnectedAt !== null);
  if (openingDay !== null)
    return connected
      ? { kind: 'opening-day', openingDay }
      : { kind: 'results-only', openingDay: resultedOnly(openingDay) };
  const entered = hasEntered(home);
  return !connected && entered
    ? { kind: 'results-only', openingDay: null }
    : { kind: 'no-notices', hasEntered: entered };
}

export function clockTitle(view: ClockView): string {
  switch (view.kind) {
    case 'no-business':
      return '내 사업장';
    case 'no-notices':
      return '오늘 내 공고';
    case 'results-only':
      return '오늘 내 결과';
    case 'opening-day':
      return '다음 개찰까지';
  }
}

/**
 * 펼쳤을 때의 제목이다. 하루의 공고 수를 함께 말한다. 확장을 연결하기 전의 하루에는 결과가 나온 공고만 있다.
 *
 * `counted`가 아니면(앞 사업장의 숫자를 들고 새 숫자를 기다리는 동안) 건수를 쓰지 않는다. 제목은 흐리게 보일 수 없어 앞 건수가 새 건수로 읽힌다.
 */
export function clockFullTitle(view: ClockView, now: number, counted = true): string {
  if (!('openingDay' in view) || view.openingDay === null) return clockTitle(view);
  const { day, auctionCount } = view.openingDay;
  const when = relativeDay(day, kstDateTextOf(now));
  const subject = view.kind === 'results-only' ? `${when} 나온 내 결과` : `${when} 내 공고`;
  return counted ? `${subject} ${formatCount(auctionCount)}` : subject;
}

export function hourOf(instant: string): number {
  return kstTimeOf(instantMilliseconds(instant)).hour;
}

/** 다음 개찰이다. 응답이 준 시각이 지났으면 받은 줄에서 그다음 시각을 고른다. 남은 것이 없으면 null이다. */
export interface NextOpening {
  readonly openedAt: string;
  readonly day: string;
  readonly auctionCount: number;
}

export function nextOpening(openingDay: OpeningDay, now: number): NextOpening | null {
  const { next, rows } = openingDay;
  if (next !== null && instantMilliseconds(next.openedAt) > now) return next;
  const upcoming = rows.filter(
    (row) => row.state.kind === 'before-opening' && instantMilliseconds(row.openedAt) > now
  );
  const openedAt = upcoming
    .map((row) => row.openedAt)
    .toSorted((left, right) => instantMilliseconds(left) - instantMilliseconds(right))[0];
  if (openedAt === undefined) return null;
  const auctions = new Set(
    upcoming.filter((row) => row.openedAt === openedAt).map((row) => row.auctionId)
  );
  return { openedAt, day: openingDay.day, auctionCount: auctions.size };
}

/** 시간대 구슬이다. 응답을 받은 뒤 개찰 시각이 지난 공고는 결과를 기다리는 공고로 본다. */
export function dialHours(openingDay: OpeningDay, now: number): readonly DialHour[] {
  return openingDay.hours.map((entry) => {
    const waiting = openingDay.rows.filter(
      (row) => row.state.kind === 'before-opening' && hourOf(row.openedAt) === entry.hour
    );
    // 줄이 상한에서 잘려 이 시간대 줄이 없으면 응답이 센 수를 그대로 믿는다.
    const before =
      waiting.length === 0
        ? entry.beforeOpening > 0
        : waiting.some((row) => instantMilliseconds(row.openedAt) > now);
    const awaiting = entry.rosterPending > 0 || entry.beforeOpening > 0;
    return {
      hour: entry.hour,
      count: entry.auctionCount,
      state: before ? 'before' : awaiting ? 'awaiting' : 'resulted'
    };
  });
}

/** 기본 칸 가운데의 큰 글과 그 아래 한 줄이다. */
export interface ClockFace {
  /** 아직 읽지 못한 건수면 null이다. */
  readonly main: string | null;
  readonly sub: string;
  /** 곧 있을 개찰의 시각이다. 있으면 큰 글이 분 대신 초까지 센다. */
  readonly countsTo: string | null;
}

/** `unreadLanes`는 소식을 읽지 못한 갈래다. */
export function clockFace(
  view: ClockView,
  now: number,
  unreadLanes: readonly IntakeLane[]
): ClockFace {
  const resultedText = (count: number) =>
    isUnread(count, 'results', unreadLanes) ? null : formatCount(count);
  if (view.kind === 'no-business')
    return { main: formatCount(0), sub: '넣은 공고', countsTo: null };
  if (view.kind === 'no-notices')
    return {
      main: view.hasEntered ? resultedText(0) : formatCount(0),
      sub: '넣은 공고',
      countsTo: null
    };
  if (view.kind === 'results-only')
    return {
      main: resultedText(view.openingDay?.auctionCount ?? 0),
      sub: '오늘 나온 결과',
      countsTo: null
    };
  const { openingDay } = view;
  const next = nextOpening(openingDay, now);
  if (next === null)
    return {
      main: '오늘은 끝',
      sub: `오늘 ${formatCount(openingDay.auctionCount)}`,
      countsTo: null
    };
  const today = kstDateTextOf(now);
  const left = instantMilliseconds(next.openedAt) - now;
  return {
    main:
      next.day === today
        ? leftMinutesText(left)
        : `${relativeDay(next.day, today)} ${hourOf(next.openedAt)}시`,
    // 큰 글이 가리킨 그 시각의 공고만 센다. 그날 모두 몇 건인지는 펼친 제목이 말한다.
    sub: `${timeText(next.openedAt)}에 ${formatCount(next.auctionCount)}`,
    countsTo: left <= homeBeat.bySecond ? next.openedAt : null
  };
}

/** 다음 개찰의 시각(`10:30`)이다. 다음 개찰이 이 날에 없으면(오늘 개찰이 끝났으면) null이다. */
export function nextTime(openingDay: OpeningDay, now: number): string | null {
  const next = nextOpening(openingDay, now);
  return next !== null && next.day === openingDay.day ? timeText(next.openedAt) : null;
}

/** 다음 개찰의 시간대다. 다음 개찰이 이 날에 없으면 null이고 바늘도 없다. */
export function nextHour(openingDay: OpeningDay, now: number): number | null {
  const next = nextOpening(openingDay, now);
  return next !== null && next.day === openingDay.day ? hourOf(next.openedAt) : null;
}

/** 펼쳤을 때 바늘이 처음 가리킬 시간대다. 다음 개찰이 없으면 목록이 시작하는 첫 시간대다. */
export function firstHour(openingDay: OpeningDay, now: number): number | null {
  return nextHour(openingDay, now) ?? openingDay.hours[0]?.hour ?? null;
}

/** 고리를 채울 지금 시각(시, 분은 소수)이다. 오늘이 아닌 날은 아직 하나도 지나지 않아 null이다. */
export function hourOfNow(openingDay: OpeningDay | null, now: number): number | null {
  if (openingDay === null || openingDay.day !== kstDateTextOf(now)) return null;
  const { hour, minute } = kstTimeOf(now);
  return hour + minute / 60;
}
