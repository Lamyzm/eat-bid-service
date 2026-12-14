/**
 * @module 책임: 수집 표지 읽기 결과와 즉시 반영 목록 상태를 머리 한 줄의 view(갈래 글·건수 문장·기다림 칩·멈춤 글)로 모은다.
 * 머리 부품은 이 view만 그리고 판정하지 않는다.
 */
import type { IntakeLaneStatus, IntakeStatusV1Response } from '@/api/intake';
import {
  arrivedSentence,
  outsideText,
  presentIntakeLane,
  queuedText,
  reloadText,
  type ArrivalBatch,
  type IntakeLaneView,
  type IntakeNoun
} from './present-intake';

/**
 * 머리 오른쪽의 기다림 칸. 셋이 한꺼번에 올 수 있어도 한 칸에 하나만 둔다 — 다시 읽기는 기다리는 줄까지 모두 새로 받으므로 가장
 * 앞서고, 끼울 줄이 조건 밖 알림보다 앞선다.
 */
export type IntakeWaiting =
  | { readonly kind: 'none' }
  | { readonly kind: 'reload'; readonly text: string }
  | { readonly kind: 'queued'; readonly text: string }
  | { readonly kind: 'outside'; readonly text: string };

export interface IntakeHeaderView {
  readonly lane: IntakeLaneView;
  /** `role="status"` 안의 건수 문장. 없으면 빈 글이다. */
  readonly arrived: string;
  /** 건수 문장을 낸 묶음. 같은 건수가 연달아 와도 낭독기가 다시 읽도록 묶음이 바뀌면 문장 자리를 새로 꽂는다. */
  readonly arrivedKey: number | null;
  readonly waiting: IntakeWaiting;
  readonly paused: boolean;
  /** 멈춤 단추의 팁 글. 단추 이름은 늘 `자동 반영 멈춤`이고 눌림 상태가 멈춤을 말한다. */
  readonly pauseHint: string;
}

export interface IntakeHeaderInput {
  readonly noun: IntakeNoun;
  /** 이 목록이 보는 갈래. 넣을 공고는 `notices`, 결과는 `results`다. */
  readonly lane: 'notices' | 'results';
  /** 표지를 못 읽었으면 `null`이다. */
  readonly status: IntakeStatusV1Response | null;
  /** `수집 중 · 10:05 시작`을 띄우는 화면(오늘 수집)만 `true`다. */
  readonly showCollecting: boolean;
  readonly batch: ArrivalBatch | null;
  readonly queued: number;
  readonly outside: number;
  readonly reload: boolean;
  readonly paused: boolean;
}

export const PAUSE_LABEL = '자동 반영 멈춤';

function laneOf(
  status: IntakeStatusV1Response | null,
  lane: IntakeHeaderInput['lane']
): IntakeLaneStatus | null {
  return status === null ? null : status[lane];
}

export function presentIntakeHeader(input: IntakeHeaderInput): IntakeHeaderView {
  const asOf = input.status?.asOf ?? null;
  return {
    lane: presentIntakeLane(laneOf(input.status, input.lane), asOf, {
      showCollecting: input.showCollecting
    }),
    arrived: arrivedSentence(input.noun, input.batch, asOf),
    arrivedKey: input.batch?.id ?? null,
    waiting: presentWaiting(input),
    paused: input.paused,
    pauseHint: input.paused ? '자동 반영 다시 켜기' : '자동 반영 멈추기'
  };
}

function presentWaiting(input: IntakeHeaderInput): IntakeWaiting {
  if (input.reload) return { kind: 'reload', text: reloadText(input.noun) };
  if (input.queued > 0) return { kind: 'queued', text: queuedText(input.noun, input.queued) };
  if (input.outside > 0) return { kind: 'outside', text: outsideText(input.noun, input.outside) };
  return { kind: 'none' };
}
