/**
 * @module 책임: 오늘 회차 두 갈래(새 공고·개찰 결과)를 바닥 회차 띠 표시 모델 — 시간 축(KST 시각 → 0~1 자리)·회차 막대 높이·지금 선·
 * 아침 정리 회차 상자 — 로 옮긴다(web redesign 05 §5.5, 09 §9.1 규칙 8).
 *
 * 축은 업무 시간(07~21시 KST)을 기본으로 하고 회차·지금이 그 밖이면 넓힌다. 막대 높이는 그 갈래 회차 건수 가운데 가장 큰 값 대비다 —
 * 두 갈래의 건수 크기가 달라 한 눈금에 두면 결과 막대가 보이지 않는다.
 */
import type { IntakeTodayRun } from '@/api/intake';
import { Temporal } from '@eatbid/domain';
import { formatCount } from '@/shared/lib/number-format';

import { kstClock } from './present-today-lists';

const SEOUL = 'Asia/Seoul';
const AXIS_FROM = 7 * 60;
const AXIS_TO = 21 * 60;
/** 건수가 있는 회차가 점처럼 사라지지 않게 두는 가장 낮은 막대 높이(0~1)다. */
const MIN_BAR = 0.18;

export interface BandMark {
  readonly key: string;
  /** 축 위 자리 0~1. 회차가 끝난 시각이다 — 줄은 회차가 끝나야 들어온다. */
  readonly x: number;
  /** 막대 높이 0~1. 0이면 받은 것 없는 회차(빈 동그라미)다. */
  readonly height: number;
  /** 낭독·팁 글 `10:40 수집 · 새 공고 3건`. */
  readonly label: string;
}

export interface BandView {
  readonly ticks: readonly { readonly label: string; readonly x: number }[];
  readonly notices: readonly BandMark[];
  readonly results: readonly BandMark[];
  /** 아침 정리 회차. 시간 축 밖 상자에 따로 둔다. */
  readonly reconcile: readonly {
    readonly key: string;
    readonly time: string;
    readonly text: string;
  }[];
  readonly now: { readonly x: number; readonly label: string } | null;
  /** 띠 전체를 한 문장으로 낭독한다. */
  readonly summary: string;
}

function minuteOfDay(instant: string): number {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO(SEOUL);
  return time.hour * 60 + time.minute;
}

function marksOf(
  runs: readonly IntakeTodayRun[],
  noun: string,
  place: (minute: number) => number
): BandMark[] {
  const polls = runs.filter((run) => run.kind === 'poll');
  const most = Math.max(0, ...polls.map((run) => run.count));
  return polls.map((run) => ({
    key: run.runId,
    x: place(minuteOfDay(run.endedAt)),
    height: run.count === 0 || most === 0 ? 0 : Math.max(MIN_BAR, run.count / most),
    label: `${kstClock(run.endedAt)} 수집 · ${noun} ${formatCount(run.count)}`
  }));
}

export function presentBand(input: {
  readonly notices: readonly IntakeTodayRun[];
  readonly results: readonly IntakeTodayRun[];
  /** 표지를 읽은 서버 시각. 없으면 지금 선을 그리지 않는다. */
  readonly asOf: string | null;
}): BandView {
  const polls = [...input.notices, ...input.results].filter((run) => run.kind === 'poll');
  const minutes = polls.map((run) => minuteOfDay(run.endedAt));
  const nowMinute = input.asOf === null ? null : minuteOfDay(input.asOf);
  const from = Math.floor(Math.min(AXIS_FROM, ...minutes) / 60) * 60;
  const to = Math.ceil(Math.max(AXIS_TO, ...minutes, nowMinute ?? 0) / 60) * 60;
  const place = (minute: number) => (minute - from) / (to - from);
  const ticks: { label: string; x: number }[] = [];
  for (let hour = Math.ceil(from / 60); hour * 60 <= to; hour += 1) {
    if (hour % 2 === 0) ticks.push({ label: `${hour}시`, x: place(hour * 60) });
  }
  const reconcile = [
    ...input.notices
      .filter((run) => run.kind === 'reconcile')
      .map((run) => ({ run, noun: '새 공고' })),
    ...input.results
      .filter((run) => run.kind === 'reconcile')
      .map((run) => ({ run, noun: '개찰 결과' }))
  ].map(({ run, noun }) => ({
    key: run.runId,
    time: `${kstClock(run.startedAt)} 정리`,
    text: `${noun} ${formatCount(run.count)}`
  }));
  const notices = marksOf(input.notices, '새 공고', place);
  const results = marksOf(input.results, '개찰 결과', place);
  return {
    ticks,
    notices,
    results,
    reconcile,
    now:
      input.asOf === null || nowMinute === null
        ? null
        : { x: place(nowMinute), label: kstClock(input.asOf) },
    summary: `오늘 새 공고 수집 ${formatCount(notices.length, '번')}, 개찰 결과 수집 ${formatCount(results.length, '번')}`
  };
}
