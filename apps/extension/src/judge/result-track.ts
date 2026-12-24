/**
 * @module 책임: 개찰 결과 판의 가로 선(eatbid 추천·낙찰·내 값을 투찰률 자리에 찍은 점 셋과 하한 세로줄)이 놓일 자리와, 그 위 한 줄(eatbid 추천이었다면
 * 낙찰인지)을 정하는 규칙을 소유한다. 그림의 폭은 백분율이라 패널 폭이 달라도 같은 자리에 선다.
 */
import type { MyPanelNoticeV1Response, PanelNoticeReplayedEatbidWire } from '@eatbid/contracts/api/v1/me';
import { CUSTOMER_STATES } from '@eatbid/state-words';

import { fixedRate, milliRate } from './value-gap';

type Opened = Extract<MyPanelNoticeV1Response, { state: 'opened' }>;

export interface TrackPoint {
  readonly role: 'eatbid' | 'mine' | 'winner' | 'runner-up';
  readonly name: string;
  /** 이름이 길어 줄여도 남아야 하는 말이다(`낙찰`). */
  readonly suffix: string | null;
  readonly percent: string;
  /** 왼쪽 끝에서의 자리(%)다. */
  readonly at: number;
  /** 이름표를 선 위에 둔다. 셋이면 가운데 값만 위라 이웃한 이름이 겹치지 않는다. */
  readonly above: boolean;
}

export interface ResultTrack {
  readonly title: string;
  readonly floor: { readonly percent: string; readonly at: number } | null;
  /** 둘보다 적으면 비운다. 점 하나로는 견줄 것이 없다. */
  readonly points: readonly TrackPoint[];
}

const VERDICT = { won: '낙찰', lost: '낙찰 아님', 'below-floor': '하한미달' } as const;

/** 값이 없는 까닭의 제목이다. 넣을 공고 화면과 같은 사전 글을 쓴다. */
export function noValueTitle(reason: Extract<PanelNoticeReplayedEatbidWire, { state: 'none' }>['reason']): string {
  return CUSTOMER_STATES[reason === 'not-computed' ? 'value.not-yet' : 'value.not-offered'].title as string;
}

function titleOf(eatbid: PanelNoticeReplayedEatbidWire, outcome: Opened['outcome']): string {
  if (eatbid.state === 'none') return noValueTitle(eatbid.reason);
  if (eatbid.verdict !== null) return `eatbid 추천이었다면 ${VERDICT[eatbid.verdict]}`;
  return outcome === 'awarded' ? 'eatbid 추천이었다면 결과 모름' : `eatbid 추천 ${fixedRate(eatbid.value.rate.value)}%`;
}

type Marked = Omit<TrackPoint, 'percent' | 'at' | 'above'> & { readonly rate: string };

function marks(notice: Opened): Marked[] {
  const { own, winner, runnerUp, eatbid } = notice;
  const won = own?.result === 'won';
  const found: (Marked | null)[] = [
    eatbid.state === 'value' ? { role: 'eatbid', name: 'eatbid 추천', suffix: null, rate: eatbid.value.rate.value } : null,
    // 내가 낙찰받은 공고에서는 내 값이 곧 낙찰 값이라 점을 하나만 찍고, 견줄 상대로 2등 업체를 둔다.
    won || winner?.value == null ? null : { role: 'winner', name: winner.name ?? '낙찰 업체', suffix: winner.name === null ? null : '낙찰', rate: winner.value.rate.value },
    own?.value == null ? null : { role: 'mine', name: '내 값', suffix: null, rate: own.value.rate.value },
    (won || own === null) && runnerUp?.value != null ? { role: 'runner-up', name: runnerUp.name ?? '2등 업체', suffix: null, rate: runnerUp.value.rate.value } : null,
  ];
  return found.filter((mark) => mark !== null);
}

/** 양 끝을 13%와 87%에 둬 끝 점의 이름표가 칸 밖으로 나가지 않는다. */
const EDGE = 13;

export function resultTrack(notice: Opened): ResultTrack {
  const found = marks(notice);
  const eatbidUnder = notice.eatbid.state === 'value' && notice.eatbid.verdict === 'below-floor';
  const floorRate = notice.floor !== null && (eatbidUnder || notice.own?.result === 'below-floor') ? notice.floor.rate.value : null;
  const places = [...found.map((mark) => mark.rate), ...(floorRate === null ? [] : [floorRate])].map(milliRate);
  const [low, high] = [Math.min(...places), Math.max(...places)];
  const at = (rate: string) => (high === low ? 50 : Math.round((EDGE + ((milliRate(rate) - low) / (high - low)) * (100 - EDGE * 2)) * 100) / 100);
  const order = [...found].sort((left, right) => milliRate(left.rate) - milliRate(right.rate));
  return {
    title: titleOf(notice.eatbid, notice.outcome),
    floor: floorRate === null ? null : { percent: fixedRate(floorRate), at: at(floorRate) },
    points: found.length < 2 ? [] : found.map(({ rate, ...mark }) => ({ ...mark, percent: fixedRate(rate), at: at(rate), above: order.findIndex((other) => other.role === mark.role) === 1 })),
  };
}
