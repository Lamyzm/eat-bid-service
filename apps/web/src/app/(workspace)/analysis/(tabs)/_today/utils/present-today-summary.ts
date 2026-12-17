/**
 * @module 책임: 오늘 수집 머리 띠(오늘 새 공고·받은 개찰 결과 두 숫자와 갈래마다의 수집 상태)와 두 칸 머리의 기다림·건수 문장을 수집
 * 표지와 즉시 반영 상태에서 고른다(web redesign 05 §5.5, 02 §2.5). 판정은 서버 `state`가 하고 여기서는 글만 고른다.
 */
import type { IntakeStatusV1Response, IntakeTodayV1Response } from '@/api/intake';
import {
  presentIntakeHeader,
  type ArrivalBatch,
  type IntakeHeaderView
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
  readonly paused: boolean;
  readonly pauseHint: string;
}

/** 머리 숫자는 시도 거름과 무관한 그 날 갈래 전체 줄 수(`meta.sampleCount`)다 — 펼친 쪽의 줄 수가 아니다. */
function countOf(response: IntakeTodayV1Response): AnswerNumberView {
  return { kind: 'value', number: groupDigits(response.meta.sampleCount), unit: '건' };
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
      // 오늘 수집만 도는 회차를 `HH:MM부터 수집 중`으로 띄운다(02 §2.5).
      showCollecting: true,
      batch: state.batch,
      queued: state.queued,
      outside: 0,
      reload: false,
      paused: input.paused
    });
  const notices = header('notices', input.notices);
  return {
    notices: { count: countOf(input.notices.response), header: notices },
    results: { count: countOf(input.results.response), header: header('results', input.results) },
    paused: input.paused,
    pauseHint: notices.pauseHint
  };
}
