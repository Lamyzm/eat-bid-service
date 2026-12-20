/**
 * @module 책임: 결과 `내 공고` 머리 개표판의 표시 모델 — 그날 제목·열린 공고 수·결과 말별 줄 수, 시각 축의 칸(10분 단위로 묶은 사업장 줄
 * 모양)과 눈금, 오늘이면 지금 선 — 을 장부 응답의 `openingDay`와 즉시 반영 줄에서 만든다(#1143). 화면은 결과 말을 다시 판정하지 않는다.
 */
import type {
  MyAuctionLedgerOpeningDayWire,
  MyAuctionLedgerResult
} from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';
import { formatCount } from '@/shared/lib/number-format';

import { resultMarkOf } from './present-ledger-row';

/** 개표판 칸 하나가 묶는 분이다. 개찰은 정각·30분 덩어리로 열리지만 10:05처럼 어긋난 공고도 옆 덩어리와 겹치지 않게 10분으로 묶는다. */
const BUCKET_MINUTES = 10;
/** 축은 적어도 09시~15시다(시안). 그 밖에 열린 줄이 있으면 그 시까지 넓힌다. */
const AXIS_FROM_HOUR = 9;
const AXIS_TO_HOUR = 15;
/**
 * 한 열에 위로 쌓는 모양 수다. 축 높이(22rem)에서 건수 글 자리를 뺀 만큼이고 시안의 정각 18줄이 한 열에 든다. 넘치면 옆으로 한 열 더
 * 서되, 열마다 바닥부터 쌓고 낙찰·하한 위가 든 첫 열이 왼쪽이다.
 */
export const OPENING_BOARD_STACK_ROWS = 18;

export type OpeningBoardTally =
  | 'won'
  | 'above-floor'
  | 'below-floor'
  | 'failed'
  | 'unknown'
  | 'roster-pending'
  | 'before-opening';

/**
 * 요약 칸은 결과 말 일곱 하나씩이다. 칸 수는 날·결과와 상관없이 같다 — 들어온 결과로 칸이 생기거나 사라지면 판 높이가 바뀐다. 모양이
 * 같은 둘(유찰·결과 모름, 명단 나오기 전·개찰 전)도 한 칸에 묶지 않는다 — 실제 서비스는 상태 하나에 이름 하나를 쓴다.
 */
export type OpeningBoardCell = OpeningBoardTally;

export interface OpeningBoardCellView {
  readonly key: OpeningBoardCell;
  readonly label: string;
  readonly count: string;
  readonly danger: boolean;
}

export interface OpeningBoardColumnView {
  /** 칸이 묶은 시각(`10:00`)이다. */
  readonly time: string;
  /** 축 왼쪽 끝에서의 자리(0~100)다. */
  readonly left: number;
  readonly lines: number;
  /** 왼쪽 열부터, 열마다 아래부터 쌓는 모양이다. 낙찰·하한 위·하한미달·답 없음·기다림 차례다. */
  readonly stacks: readonly (readonly { readonly key: string; readonly mark: RowMarkKind }[])[];
}

export interface OpeningBoardView {
  readonly title: string;
  readonly today: boolean;
  /** 열린 공고 수(단위 없는 숫자 글)다. 단위 `건`은 답 숫자가 붙인다. */
  readonly notices: string;
  readonly lines: string;
  readonly cells: readonly OpeningBoardCellView[];
  readonly columns: readonly OpeningBoardColumnView[];
  readonly ticks: readonly { readonly label: string; readonly left: number }[];
  readonly now: { readonly label: string; readonly left: number } | null;
  /** 가장 많이 한꺼번에 열린 덩어리를 말하는 문장이다. 둘 이상 열린 덩어리가 없으면 null이다. */
  readonly peak: string | null;
  /** 상한에서 잘렸으면 전체 줄 수와 그린 줄 수다. 다 실렸으면 null이다. */
  readonly cut: { readonly total: string; readonly shown: string } | null;
}

const CELL_LABEL: Readonly<Record<OpeningBoardTally, string>> = {
  won: '낙찰',
  'above-floor': '하한 위',
  'below-floor': '하한미달',
  failed: '유찰',
  unknown: '결과 모름',
  'roster-pending': '명단 나오기 전',
  'before-opening': '개찰 전'
};

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

const STACK_ORDER: readonly OpeningBoardTally[] = [
  'won',
  'above-floor',
  'below-floor',
  'failed',
  'unknown',
  'roster-pending',
  'before-opening'
];

function markOfTally(tally: OpeningBoardTally): RowMarkKind {
  return tally === 'before-opening' ? 'before-opening' : resultMarkOf(tally);
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_unused, index) =>
    items.slice(index * size, (index + 1) * size)
  );
}

function minutesOf(instant: string): number {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  return time.hour * 60 + time.minute;
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function spoken(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return minute === 0 ? `${hour}시 정각` : `${hour}시 ${minute}분`;
}

/** 가장 많이 한꺼번에 열린 덩어리 문장이다. 오늘 아직 오지 않은 덩어리는 열릴 일이라 `열려요`로 말한다. */
function peakSentence(
  peak: { readonly start: number; readonly notices: number },
  ahead: boolean
): string {
  const count = formatCount(peak.notices);
  return ahead
    ? `${spoken(peak.start)}에 내 공고 ${count}이 한꺼번에 개찰돼요.`
    : `${spoken(peak.start)}에 내 공고 ${count}이 한꺼번에 개찰됐어요.`;
}

export function presentOpeningBoard(input: {
  readonly day: MyAuctionLedgerOpeningDayWire;
  /** 즉시 반영으로 결과 말이 바뀐 줄(`<공고 id>-<사업장 id>`)이다. 장부를 다시 읽기 전에도 판이 목록과 같은 말을 한다. */
  readonly live: ReadonlyMap<string, MyAuctionLedgerResult>;
  /** 화면이 쓰는 서버 시각이다(붙든 동안은 멈춘 시각). */
  readonly now: string;
}): OpeningBoardView {
  const { day } = input;
  const rows = day.rows.map((row) => {
    const live = input.live.get(`${row.auctionId}-${row.businessId}`);
    const tally: OpeningBoardTally =
      row.state.kind === 'before-opening' ? 'before-opening' : (live ?? row.state.result);
    return { ...row, tally, minutes: minutesOf(row.openedAt) };
  });
  const earliest = Math.min(AXIS_FROM_HOUR * 60, ...rows.map((row) => row.minutes));
  const latest = Math.max(AXIS_TO_HOUR * 60, ...rows.map((row) => row.minutes + 1));
  const from = Math.floor(earliest / 60) * 60;
  const to = Math.ceil(latest / 60) * 60;
  const left = (minutes: number) => ((minutes - from) / (to - from)) * 100;

  const buckets = new Map<number, typeof rows>();
  for (const row of rows) {
    const start = Math.floor(row.minutes / BUCKET_MINUTES) * BUCKET_MINUTES;
    buckets.set(start, [...(buckets.get(start) ?? []), row]);
  }
  const columns = [...buckets.entries()]
    .toSorted(([a], [b]) => a - b)
    .map(([start, entries]) => ({
      start,
      time: clock(start),
      left: left(start),
      lines: entries.length,
      notices: new Set(entries.map((entry) => entry.auctionId)).size,
      stacks: chunks(
        entries
          .toSorted((a, b) => STACK_ORDER.indexOf(a.tally) - STACK_ORDER.indexOf(b.tally))
          .map((entry) => ({
            key: `${entry.auctionId}-${entry.businessId}`,
            mark: markOfTally(entry.tally)
          })),
        OPENING_BOARD_STACK_ROWS
      )
    }));
  const peak = columns.reduce<(typeof columns)[number] | null>(
    (best, column) => (best === null || column.notices > best.notices ? column : best),
    null
  );
  const date = Temporal.PlainDate.from(day.day);
  const nowMinutes = minutesOf(input.now);
  const counts = new Map<OpeningBoardTally, number>();
  for (const row of rows) counts.set(row.tally, (counts.get(row.tally) ?? 0) + 1);
  return {
    title: `${date.month}월 ${date.day}일(${WEEKDAYS[date.dayOfWeek - 1]}) 개찰`,
    today: day.today,
    notices: formatCount(new Set(day.rows.map((row) => row.auctionId)).size, ''),
    lines: formatCount(day.total, '줄'),
    cells: STACK_ORDER.map((key) => {
      const count = counts.get(key) ?? 0;
      return {
        key,
        label: CELL_LABEL[key],
        count: formatCount(count, '줄'),
        danger: key === 'below-floor' && count > 0
      };
    }),
    columns: columns.map(({ notices: _notices, start: _start, ...column }) => column),
    ticks: Array.from({ length: (to - from) / 60 + 1 }, (_unused, index) => from + index * 60).map(
      (minutes) => ({ label: `${String(minutes / 60).padStart(2, '0')}시`, left: left(minutes) })
    ),
    now:
      day.today && nowMinutes >= from && nowMinutes <= to
        ? { label: `지금 ${clock(nowMinutes)}`, left: left(nowMinutes) }
        : null,
    peak:
      peak === null || peak.notices < 2
        ? null
        : peakSentence(peak, day.today && peak.start > nowMinutes),
    cut:
      day.total > day.rows.length
        ? { total: formatCount(day.total, '줄'), shown: formatCount(day.rows.length, '줄') }
        : null
  };
}
