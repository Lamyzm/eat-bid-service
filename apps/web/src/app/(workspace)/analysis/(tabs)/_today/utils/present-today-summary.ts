/**
 * @module 책임: 오늘 수집 머리 띠(오늘 새 공고·받은 개찰 결과 두 숫자와 판 전체의 수집 상태 한 줄)와 두 칸 머리의 기다림·건수 문장을 수집
 * 표지와 즉시 반영 상태에서 고른다(web redesign 05 §5.5, 02 §2.5). 판정은 서버 `state`가 하고 여기서는 글만 고른다.
 */
import type { IntakeStatusV1Response, IntakeTodayV1Response } from '@/api/intake';
import {
  presentIntakeHeader,
  type ArrivalBatch,
  type IntakeHeaderView,
  type IntakeLaneView
} from '@/capabilities/live-intake';
import { groupDigits } from '@/shared/lib/number-format';
import type { AnswerNumberView } from '@/shared/ui/answer-number';

export interface TodayLaneState {
  readonly response: IntakeTodayV1Response;
  readonly batch: ArrivalBatch | null;
  readonly queued: number;
}

export interface TodaySummaryView {
  readonly notices: { readonly count: AnswerNumberView; readonly header: IntakeHeaderView };
  readonly results: { readonly count: AnswerNumberView; readonly header: IntakeHeaderView };
  /** 머리 띠에 한 번만 두는 수집 상태다(core9 `● 수집 중 · 10:40 시작`). */
  readonly lane: IntakeLaneView;
  readonly paused: boolean;
  readonly pauseHint: string;
}

/** 머리 숫자는 시도 거름과 무관한 그 날 갈래 전체 줄 수(`meta.sampleCount`)다 — 펼친 쪽의 줄 수가 아니다. */
function countOf(response: IntakeTodayV1Response): AnswerNumberView {
  return { kind: 'value', number: groupDigits(response.meta.sampleCount), unit: '건' };
}

/**
 * 두 갈래 상태를 머리 한 줄로 고른다. 늦음이 가장 앞이다 — 한 갈래라도 늦으면 사장님이 eaT를 직접 봐야 하기 때문이다. 다음은 도는 회차다.
 * 같은 종류가 둘이면 새 공고 갈래를 쓴다 — 오늘 수집의 1차 질문이 새 공고다.
 */
function laneOf(notices: IntakeLaneView, results: IntakeLaneView): IntakeLaneView {
  for (const kind of ['late', 'collecting'] as const) {
    const hit = [notices, results].find((lane) => lane.kind === kind);
    if (hit !== undefined) return hit;
  }
  return notices.kind === 'unknown' ? results : notices;
}

export function presentTodaySummary(input: {
  readonly status: IntakeStatusV1Response | null;
  readonly notices: TodayLaneState;
  readonly results: TodayLaneState;
  readonly paused: boolean;
}): TodaySummaryView {
  const header = (lane: 'notices' | 'results', state: TodayLaneState) =>
    presentIntakeHeader({
      noun: lane === 'notices' ? '공고' : '결과',
      lane,
      status: input.status,
      // 오늘 수집만 도는 회차를 `수집 중 · HH:MM 시작`으로 띄운다(02 §2.5).
      showCollecting: true,
      batch: state.batch,
      queued: state.queued,
      outside: 0,
      reload: false,
      paused: input.paused
    });
  const notices = header('notices', input.notices);
  const results = header('results', input.results);
  return {
    notices: { count: countOf(input.notices.response), header: notices },
    results: { count: countOf(input.results.response), header: results },
    lane: laneOf(notices.lane, results.lane),
    paused: input.paused,
    pauseHint: notices.pauseHint
  };
}
