/**
 * @module 책임: 오늘 회차 두 갈래(새 공고·개찰 결과)를 바닥 회차 띠 표시 모델 — 시간 축(KST 시각 → 0~1 자리)·회차 막대 높이·지금 선·
 * 아침 정리 회차 상자 — 로 옮긴다(web redesign 05 §5.5, 09 §9.1 규칙 8).
 *
 * 축은 업무 시간(07~21시 KST)을 기본으로 하고, 그 밖에 받은 것이 있는 회차나 지금 시각이 있으면 넓힌다. 수집은 24시간 돌아(ADR 0133) 밤에는
 * 받은 것 없는 회차가 대부분이다. 그 동그라미까지 넣으면 축이 늘 하루 전체가 되어 낮 막대가 좁아지므로 띠에서 뺀다. 막대 높이는 그 갈래 회차 건수 가운데 가장 큰 값 대비다 —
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

/** 띠에 그릴 수집 회차다. 업무 시간 밖의 받은 것 없는 회차는 뺀다. */
function drawnPolls(runs: readonly IntakeTodayRun[]): readonly IntakeTodayRun[] {
  return runs.filter((run) => {
    if (run.kind !== 'poll') return false;
    const minute = minuteOfDay(run.endedAt);
    return run.count > 0 || (minute >= AXIS_FROM && minute <= AXIS_TO);
  });
}

function pollCount(runs: readonly IntakeTodayRun[]): number {
  return runs.filter((run) => run.kind === 'poll').length;
}

function marksOf(
  polls: readonly IntakeTodayRun[],
  noun: string,
  place: (minute: number) => number
): BandMark[] {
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
  const noticePolls = drawnPolls(input.notices);
  const resultPolls = drawnPolls(input.results);
  const nowMinute = input.asOf === null ? null : minuteOfDay(input.asOf);
  const minutes = [...noticePolls, ...resultPolls].map((run) => minuteOfDay(run.endedAt));
  if (nowMinute !== null) minutes.push(nowMinute);
  const from = Math.floor(Math.min(AXIS_FROM, ...minutes) / 60) * 60;
  const to = Math.ceil(Math.max(AXIS_TO, ...minutes) / 60) * 60;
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
  return {
    ticks,
    notices: marksOf(noticePolls, '새 공고', place),
    results: marksOf(resultPolls, '개찰 결과', place),
    reconcile,
    now:
      input.asOf === null || nowMinute === null
        ? null
        : { x: place(nowMinute), label: kstClock(input.asOf) },
    summary: `오늘 새 공고 수집 ${formatCount(pollCount(input.notices), '번')}, 개찰 결과 수집 ${formatCount(pollCount(input.results), '번')}`
  };
}
