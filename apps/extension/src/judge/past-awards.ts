/**
 * @module 책임: `이 학교 지난 낙찰` 칸이 보일 다섯 건(달, 낙찰 업체, 기초금액 대비 %)과, 추천이나 넣은 값에서 건마다 얼마나 떨어졌는지를 패널 공고
 * 기록에서 정하는 규칙을 소유한다. 어느 공고를 싣는지(하한율이 같은 최근 다섯 건)는 서버가 정한다(#1389, PDR-0047 결정 3).
 */
import type { PanelPastAwardsWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { PanelNoticeFact } from './server-facts';
import { fixedRate, milliRate } from './value-gap';

/** 다섯 건을 견줄 기준이다. 넣은 값을 알면 넣은 값, 아니면 추천이다. */
export interface AwardBase {
  readonly label: '추천' | '넣은 값';
  readonly percent: string;
}

/** 기준에서 떨어진 만큼이다. `points`는 `1.072`처럼 %p의 숫자만이다. */
export interface AwardGap {
  readonly side: 'above' | 'below' | 'same';
  readonly points: string;
}

export interface PastAwardRow {
  /** `11월`이다. 같은 달에 두 건이 있으면 모두 `11-24`로 쓴다. */
  readonly when: string;
  readonly winner: string;
  /** 낙찰 업체가 이 계정의 사업장이다. 이름이 아니라 서버가 맞춘 id로 안다(AGENTS 2). */
  readonly mine: boolean;
  readonly percent: string;
  readonly gap: AwardGap | null;
}

/** `pending`은 아직 묻는 중이라 칸의 자리만 지킨다. `none`은 하한율이 같은 낙찰이 없다는 서버의 답이다. */
export type PastAwards =
  | { readonly state: 'pending' }
  | { readonly state: 'none' }
  | {
    readonly state: 'rows';
    readonly rows: readonly PastAwardRow[];
    readonly base: AwardBase | null;
    readonly above: number;
    readonly below: number;
  };

const UNKNOWN_FIRM = '업체 이름 모름';

function openedDay(openedAt: string): Temporal.PlainDate {
  return Temporal.Instant.from(openedAt).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
}

const two = (value: number): string => String(value).padStart(2, '0');

/**
 * 이름표 폭이 좁아 달만 쓴다. 같은 달이 둘이면 어느 공고인지 가를 수 없어 날짜로 쓰고, 열두 달이 넘은 것은 올해의 같은 달로 읽히지 않게 연도를
 * 붙인다.
 */
function whenLabels(days: readonly Temporal.PlainDate[], today: Temporal.PlainDate): readonly string[] {
  const oldest = today.subtract({ months: 11 }).with({ day: 1 });
  const months = days.map((day) => (Temporal.PlainDate.compare(day, oldest) < 0 ? `’${two(day.year % 100)}.${day.month}` : `${day.month}월`));
  if (new Set(months).size === months.length) return months;
  return days.map((day) => `${two(day.month)}-${two(day.day)}`);
}

/** 보이는 자릿수에서 뺀다. 두 값을 손으로 빼도 같은 숫자가 나온다. */
export function awardGap(percent: string, base: string): AwardGap {
  const milli = milliRate(percent) - milliRate(base);
  const distance = Math.abs(milli);
  return {
    side: milli === 0 ? 'same' : milli > 0 ? 'above' : 'below',
    points: `${Math.floor(distance / 1000)}.${String(distance % 1000).padStart(3, '0')}`,
  };
}

function rowsOf(wire: PanelPastAwardsWire, today: Temporal.PlainDate, base: AwardBase | null): readonly PastAwardRow[] {
  const labels = whenLabels(wire.rows.map((row) => openedDay(row.openedAt)), today);
  return wire.rows.map((row, index) => {
    const percent = fixedRate(row.value.rate.value);
    return {
      when: labels[index] ?? '',
      winner: row.winnerName ?? UNKNOWN_FIRM,
      mine: row.wonBusinessId != null,
      percent,
      gap: base === null ? null : awardGap(percent, base.percent),
    };
  });
}

/** 묻지 못했거나 기관·하한율을 모르는 공고면 null이고 칸을 두지 않는다. 없음과 모름을 같은 글로 말하지 않는다(AGENTS 3). */
export function pastAwards(fact: PanelNoticeFact | undefined, today: Temporal.PlainDate, base: AwardBase | null): PastAwards | null {
  if (fact === undefined) return { state: 'pending' };
  if (fact.kind !== 'answered' || !('pastAwards' in fact.response) || fact.response.pastAwards === null) return null;
  const rows = rowsOf(fact.response.pastAwards, today, base);
  if (rows.length === 0) return { state: 'none' };
  const count = (side: AwardGap['side']) => rows.filter((row) => row.gap?.side === side).length;
  return { state: 'rows', rows, base, above: count('above'), below: count('below') };
}

/** `추천보다 높음 3번, 낮음 2번`이다. 견줄 기준이 없으면 null이다. */
export function awardSummary(past: Extract<PastAwards, { state: 'rows' }>): string | null {
  if (past.base === null) return null;
  const parts = [past.above > 0 ? `높음 ${past.above}번` : null, past.below > 0 ? `낮음 ${past.below}번` : null].filter((part) => part !== null);
  return parts.length === 0 ? `모두 ${past.base.label}과 같음` : `${past.base.label}보다 ${parts.join(', ')}`;
}
