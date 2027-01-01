/**
 * @module 책임: 시계 칸 하나가 보일 것 — 다이얼, 다음 마감이나 개찰, 큰 수와 줄, 한 줄 알림 — 을 오늘과 다음 마감일의 재료에서 정한다. 접힌 칸과 펼친 칸이 같은 것을
 * 쓴다.
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { formatCount } from '@/shared/lib/number-format';

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { dateText, timeText, weekdayName } from '@/app/(workspace)/home/_utils/kst-text';
import { comingDayName } from '@/app/(workspace)/home/_utils/national-days';
import {
  firstClosingOf,
  hourSlots,
  nextStopOf,
  type DayCount,
  type DayPhase,
  type HourSlot,
  type NextStop
} from './day-board';
import type { DaySummary, TodayCount } from './day-count';
import { dayTotal, RECOMMEND, type DayTotal, type UnreadLanes } from './day-lines';
import type { DayNotice, LineNotice } from './day-notices';
import { NO_PASS } from './notice-word';

export interface ClockBoard {
  /** `day`가 어느 때인가다. 다음 마감일을 보이면 `off`이고, 그때도 오늘 개찰은 남아 있을 수 있어 `next`와 `others`가 말한다. */
  readonly phase: DayPhase;
  /** 이 판이 말하는 지금이다. 분마다 바뀐다. */
  readonly now: number;
  /** 이 판을 읽을 때 고른 사업장이다. 비면 모든 사업장이다. */
  readonly picked: readonly string[];
  /** 이 판의 수를 센 사업장이다. */
  readonly businessIds: readonly string[];
  readonly today: string;
  /** 다이얼과 목록이 보이는 날이다. 오늘 마감이 없으면 다음 마감일이다. */
  readonly day: string;
  readonly slots: readonly HourSlot[];
  readonly notices: readonly DayNotice[];
  /** 다이얼에 없는, 오늘 개찰하는 내 공고다. 어제까지 마감했거나 마감 시각을 모른다. */
  readonly others: readonly LineNotice[];
  readonly next: NextStop | null;
  readonly total: DayTotal;
  /** 오늘 개찰한 내 공고 수다. */
  readonly opened: number;
  /** 큰 수 옆의 한마디다. 없으면 null이다. */
  readonly message: string | null;
}

const OFF_MESSAGE = '오늘 남은 마감이 없어요';
/** 개찰 전에 넣은 공고는 확장이 알려 준다. */
const CONNECT_MESSAGE = '넣은 공고는 크롬 확장을 연결하면 개찰 전에도 나와요';

function needsExtension(home: MyHomeV2Response): boolean {
  return (
    hasEntered(home) &&
    home.businesses.every(({ extensionConnectedAt }) => extensionConnectedAt === null)
  );
}

export interface ClockBoardInput {
  readonly home: MyHomeV2Response;
  readonly picked: readonly string[];
  readonly now: number;
  readonly unread: UnreadLanes;
  readonly today: TodayCount;
  /** 오늘 다음으로 마감하는 날이다. 오늘 남은 마감이 있거나 앞으로 마감하는 공고가 없으면 null이다. */
  readonly nextDay: { readonly summary: DaySummary; readonly count: DayCount | null } | null;
}

export function clockBoard({
  home,
  picked,
  now,
  unread,
  today: { count, openings, others, isIdle, ...counted },
  nextDay
}: ClockBoardInput): ClockBoard {
  const { today } = home;
  const instead = isIdle ? (nextDay?.count ?? null) : null;
  const shown = instead ?? count;
  const phase = instead === null ? counted.phase : 'off';
  const slots = hourSlots(shown);
  const following =
    nextDay === null ? null : firstClosingOf(nextDay.summary.day, nextDay.summary.closingHours);
  return {
    phase,
    now,
    picked,
    businessIds: home.businesses.map(({ businessId }) => businessId),
    today,
    day: shown.day,
    slots,
    notices: shown.notices,
    others,
    next: nextStopOf(count, openings) ?? following,
    total: dayTotal({ ...shown, phase, today, unread, openings }),
    opened: openings.results.length,
    // 다음 마감일도 없고 어제 마감한 공고의 결과만 있는 날은 시각이 하나도 없다.
    message:
      phase === 'off' || slots.length === 0
        ? OFF_MESSAGE
        : needsExtension(home)
          ? CONNECT_MESSAGE
          : null
  };
}

/**
 * 접힌 칸의 큰 수 옆 한마디다. 자리가 하나라 먼저 말할 것 하나만 고른다. 수집이 멈췄다는 말은 숫자를 언제까지의 것으로 읽을지 말하므로 맨 앞이다. 없으면 null이다.
 */
export function faceNote({ message, total, notices }: ClockBoard): string | null {
  const key = total.lines.find(({ isKey }) => isKey);
  const line = key === undefined ? null : `${key.label} ${key.value}`;
  if (key?.isStopped) return line;
  if (message !== null || line !== null) return message ?? line;
  // 개찰이 시작되면 줄은 결과를 센다. 이용권이 없다는 말은 그 뒤에도 남긴다.
  return notices.some(({ isOpen, valueState }) => isOpen && valueState === 'no-pass')
    ? `${RECOMMEND} ${NO_PASS}`
    : null;
}

/** 펼친 칸의 제목 아래 한 줄이다. */
export function sideNote({ message, phase, opened }: ClockBoard): string {
  if (message !== null) return message;
  return phase === 'mid' && opened > 0
    ? `개찰한 공고 ${formatCount(opened)}`
    : '시각을 누르면 그 시각 공고로 가요';
}

export interface NextText {
  readonly title: string;
  /** 오늘이면 남은 시간이 대신 선다. */
  readonly main: string | null;
  readonly sub: string | null;
}

/** 다음 마감이나 개찰의 글이다. 오늘이 아니면 `내일 10시`처럼 날과 시각을 크게 쓰고, 날짜와 건수를 아래에 쓴다. */
export function nextText({ next, day, today, phase }: ClockBoard): NextText {
  if (next === null) return { title: '다음 마감', main: '–', sub: null };
  if (next.day === today)
    return {
      title: next.kind === 'closing' ? '다음 마감까지' : '다음 개찰까지',
      main: null,
      // 다이얼이 다음 마감일을 보이면 이 시각은 오늘 것이라고 밝힌다.
      sub:
        phase === 'before' || next.at === null
          ? null
          : `${day === today ? '' : '오늘 '}${timeText(next.at)}에 ${formatCount(next.count)}`
    };
  const name = comingDayName(next.day, today);
  const date = dateText(next.day);
  const weekday = weekdayName(next.day);
  const rest = name === weekday ? date : name === date ? weekday : `${date} ${weekday}`;
  return {
    title: '다음 마감',
    main: `${name} ${next.hour}시`,
    sub: `${rest}, ${formatCount(next.count)}`
  };
}
