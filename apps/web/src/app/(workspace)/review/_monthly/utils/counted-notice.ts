/**
 * @module 책임: 월별 보고의 비교한 공고 목록 한 줄(개찰 날·학교·낙찰 값·내 값과 결과·eatbid 값과 그 값이면의 결과·학습에 쓴 달 표지)을
 * 장부 줄에서 만든다. 결과 말은 결과 화면 칩과 같은 갈래(낙찰·하한 위·하한미달·결과 모름)다.
 */
import { Temporal } from '@eatbid/domain';

import { eatbidStateOf } from '@/entities/auction-ledger/utils/ledger-result';
import { inSampleOf } from '@/entities/auction-ledger/utils/replay-values';

import type { ReportRow } from './report-scope';

export interface CountedNotice {
  readonly auctionId: string;
  /** "11.24 (화)" 꼴 개찰 날이다. */
  readonly dayText: string;
  readonly organization: string;
  /** 낙찰 값(기초금액 대비 %)이다. 예정가격을 몰라 옮길 수 없으면 null이다. */
  readonly winningRate: string | null;
  /** 넣은 값이다. 예정가격을 몰라 옮길 수 없으면 null이다. */
  readonly mineRate: string | null;
  readonly mineResult: NoticeResult;
  /** 다시 계산한 eatbid 값이다. 계산한 값이 없으면 null이고 결과도 null이다. */
  readonly oursRate: string | null;
  readonly oursResult: NoticeResult | null;
  /** 그 값이 모델을 고르거나 학습할 때 본 달의 값이다(`학습에 쓴 달`). */
  readonly oursInSample: boolean;
  /** 내 금액과 eatbid 값 금액이 원 단위로 다르다. */
  readonly differs: boolean;
}

/** 결과 화면 칩과 같은 갈래다. 비교한 공고는 낙찰로 끝난 공고라 유찰은 오지 않는다. */
export type NoticeResult = 'won' | 'above' | 'below' | 'unknown';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function kstDate(instant: string): Temporal.PlainDate {
  return Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
}

function dayText(instant: string): string {
  const date = kstDate(instant);
  return `${date.month}.${String(date.day).padStart(2, '0')} (${WEEKDAYS[date.dayOfWeek - 1]})`;
}

function resultOf(state: ReturnType<typeof eatbidStateOf>): NoticeResult {
  if (state === 'won' || state === 'above' || state === 'below') return state;
  return 'unknown';
}

function mineResultOf(row: ReportRow): NoticeResult {
  if (row.own?.won === true) return 'won';
  if (row.own?.belowFloor === true) return 'below';
  // 하한율을 몰라 하한 위·아래를 모르면 단정하지 않는다(AGENTS 3).
  return row.own?.belowFloor === false ? 'above' : 'unknown';
}

export function noticeOf(row: ReportRow): CountedNotice {
  const mineValue = row.own?.value ?? null;
  const ours = row.eatbid.state === 'value' ? row.eatbid.value : null;
  return {
    auctionId: row.auctionId,
    dayText: dayText(row.openedAt),
    organization: row.organization.label ?? '이름 모름',
    winningRate: row.outcome.state === 'awarded' ? (row.outcome.winning?.rate.value ?? null) : null,
    mineRate: mineValue?.rate.value ?? null,
    mineResult: mineResultOf(row),
    oursRate: ours?.rate.value ?? null,
    oursResult: ours === null ? null : resultOf(eatbidStateOf(row)),
    oursInSample: inSampleOf(row),
    differs: mineValue !== null && ours !== null && mineValue.amount.amount !== ours.amount.amount
  };
}
