/**
 * @module 책임: 투찰률 그래프의 글(점·달 칸 툴팁, 달별 칸 줄, 값 표 줄)을 ui-words 낱말로 만든다. 그림과 값 표가 같은 글을 읽게 한다.
 */
import { formatCount, formatPercent } from '@/shared/lib/number-format';

import type { RateMonth } from './rate-months';
import {
  belowFloorDepth,
  belowFloorText,
  farExcludedSentence,
  dayText,
  milliText,
  monthText,
  type RateNotice
} from './rate-values';

export type MonthRow = {
  readonly key: 'below' | 'submitted' | 'notices';
  readonly label: string;
  /** 달마다 칸이다. 내 기록 전 달은 `–`다. `alert`는 하한미달이 한 건이라도 있는 칸(붉은 굵은 글자)이다. */
  readonly cells: readonly { readonly text: string; readonly alert: boolean }[];
};

const RECORD_GAP = '–';
const plain = (text: string) => ({ text, alert: false });

/** 그래프 아래 달별 칸이다. 하한미달을 맨 위에 둔다 — 1366×768에서 아래 줄부터 잘리기 때문이다(#281 사장님 판정 r1). */
export function monthRows(
  months: readonly RateMonth[],
  showMine: boolean,
  noticeRowLabel: string
): readonly MonthRow[] {
  const notices: MonthRow = {
    key: 'notices',
    label: noticeRowLabel,
    cells: months.map((month) => plain(formatCount(month.noticeCount)))
  };
  if (!showMine) return [notices];
  return [
    {
      key: 'below',
      label: '하한미달',
      cells: months.map((month) =>
        month.mine === null
          ? plain(RECORD_GAP)
          : { text: formatCount(month.mine.belowFloor), alert: month.mine.belowFloor > 0 }
      )
    },
    {
      key: 'submitted',
      label: '넣은 공고',
      cells: months.map((month) =>
        plain(month.mine === null ? RECORD_GAP : formatCount(month.mine.submitted))
      )
    },
    notices
  ];
}

const rate = (value: { readonly value: string }) => formatPercent(value.value);

/** 점 툴팁이다. 내 값 점은 하한과의 관계를 같이 말한다. */
export function describeNotice(notice: RateNotice, which: 'winning' | 'mine'): string {
  const head = [notice.label, dayText(notice.closedOn)].filter((part) => part !== null).join(' · ');
  const floor = `하한 ${rate(notice.floor)}`;
  if (which === 'winning')
    return `${head} · 낙찰 값 ${notice.winning === null ? '유찰' : rate(notice.winning)} · ${floor}`;
  return `${head} · 내 값 ${notice.mine === null ? RECORD_GAP : rate(notice.mine)} · ${noticeStatus(notice)} · ${floor}`;
}

/** 값 표 상태 칸이다. */
export function noticeStatus(notice: RateNotice): string {
  if (notice.mine === null) return '안 넣음';
  const depth = belowFloorDepth(notice);
  if (depth !== null) return `하한미달 · ${belowFloorText(depth)}`;
  return notice.mineWon ? '낙찰' : '하한 위';
}

/** 달 칸에 마우스를 올렸을 때 나오는 줄이다. */
export function describeMonth(
  form: 'notice-points' | 'month-averages',
  month: RateMonth,
  showMine: boolean
): string {
  const lines = [monthText(month.month)];
  if (form === 'month-averages') {
    if (month.winningAverage !== null)
      lines.push(
        `낙찰 값 평균 ${milliText(month.winningAverage)}% · 낙찰 공고 ${formatCount(month.winningCount)}`
      );
    if (month.floor !== null) {
      lines.push(
        `하한선 ${milliText(month.floor.low)}~${milliText(month.floor.high)}% · 평균 ${milliText(month.floor.average)}%`
      );
    }
  }
  lines.push(`공고 ${formatCount(month.noticeCount)}`);
  if (showMine && month.mine !== null) {
    const average =
      form === 'month-averages' && month.mineAverage !== null
        ? ` · 내 값 평균 ${milliText(month.mineAverage)}%`
        : '';
    lines.push(
      `넣은 공고 ${formatCount(month.mine.submitted)} · 하한미달 ${formatCount(month.mine.belowFloor)}${average}`
    );
    if (form === 'month-averages' && month.mineFar > 0)
      lines.push(farExcludedSentence(month.mineFar));
  }
  return lines.join('\n');
}

export type ValueRow = {
  readonly key: string;
  readonly day: string;
  readonly floor: string;
  readonly winning: string;
  readonly mine: string;
  readonly status: string;
  readonly below: boolean;
};

/** 값 표 줄이다. 그림의 점 하나가 줄 하나다. */
export function valueRows(months: readonly RateMonth[], onlyMine: boolean): readonly ValueRow[] {
  return months.flatMap((month) =>
    month.notices
      .filter((notice) => !onlyMine || notice.mine !== null)
      .toSorted((first, second) =>
        first.closedOn.toString().localeCompare(second.closedOn.toString())
      )
      .map((notice) => ({
        key: notice.id,
        day: dayText(notice.closedOn),
        floor: rate(notice.floor),
        winning: notice.winning === null ? '유찰' : rate(notice.winning),
        mine: notice.mine === null ? RECORD_GAP : rate(notice.mine),
        status: noticeStatus(notice),
        below: belowFloorDepth(notice) !== null
      }))
  );
}

export type MonthValueRow = {
  readonly key: string;
  readonly month: string;
  readonly notices: string;
  readonly winning: string;
  readonly floorRange: string;
  readonly floorAverage: string;
  readonly submitted: string;
  readonly mineAverage: string;
  readonly below: string;
};

/** 심화 분석 값 표의 달 줄이다. 평균 선·띠·달 칸의 숫자를 그대로 옮긴다. */
export function monthValueRows(months: readonly RateMonth[]): readonly MonthValueRow[] {
  return months.map((month) => ({
    key: month.month.toString(),
    month: monthText(month.month),
    notices: formatCount(month.noticeCount),
    winning: month.winningAverage === null ? RECORD_GAP : `${milliText(month.winningAverage)}%`,
    floorRange:
      month.floor === null
        ? RECORD_GAP
        : `${milliText(month.floor.low)}~${milliText(month.floor.high)}%`,
    floorAverage: month.floor === null ? RECORD_GAP : `${milliText(month.floor.average)}%`,
    submitted: month.mine === null ? RECORD_GAP : formatCount(month.mine.submitted),
    mineAverage:
      month.mineAverage === null || month.mine === null
        ? RECORD_GAP
        : `${milliText(month.mineAverage)}%`,
    below: month.mine === null ? RECORD_GAP : formatCount(month.mine.belowFloor)
  }));
}
