/**
 * @module 책임: 펼친 목록에서 공고 하나의 사업장마다 보일 값을 정한다. 넣은 사업장은 실제로 넣은 값이고, 추천과 다르게 넣었을 때만 추천을 곁에 둔다. 넣지 않은
 * 사업장은 추천이다. 결과가 나온 공고에는 넣은 값만 둔다(PDR-0046 `넣은 값과 추천`).
 */
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import { isSameValue } from '@/entities/own-value/utils/own-value';
import { formatValuePercent, wonDigits } from '@/shared/lib/number-format';

import type { LineNotice } from './day-notices';
import { absentWord, noticeWord, resultWord, type NoticeWord } from './notice-word';

export interface BusinessValue {
  readonly businessId: string;
  readonly isEntered: boolean;
  /** 앞에 보일 값(기초금액 대비 %)이다. 넣었는데 값을 모르면 null이다. */
  readonly percent: string | null;
  /** 넣은 값과 다른 추천이다. 같거나 모르면 null이다. */
  readonly suggested: string | null;
  /** 이 사업장의 결과(`15등`, `하한미달`)다. 결과가 나오지 않았으면 null이다. */
  readonly result: string | null;
}

export type NoticeValues =
  /** 보일 값이 없다. */
  | { readonly kind: 'none' }
  /** 넣지도 않았고, 공고를 열어야 값이 나온다. */
  | { readonly kind: 'unopened' }
  | { readonly kind: 'one'; readonly value: BusinessValue }
  | {
      readonly kind: 'grid';
      readonly values: readonly BusinessValue[];
      /** 공고를 열어야 값이 나오는 사업장 수다. */
      readonly unopened: number;
    };

function suggestedValue(row: NoticeValueRowWire | null, businessId: string) {
  const cell = row?.businesses.find((business) => business.businessId === businessId)?.cell;
  return cell?.state === 'value'
    ? {
        percent: formatValuePercent(cell.position.baseRelativeRate.value),
        won: wonDigits(cell.position.amount.amount)
      }
    : null;
}

function businessValue(
  businessId: string,
  { bids }: LineNotice,
  row: NoticeValueRowWire | null
): BusinessValue | null {
  const bid = bids.find((candidate) => candidate.businessId === businessId);
  const suggested = suggestedValue(row, businessId);
  if (bid === undefined)
    return suggested === null
      ? null
      : { businessId, isEntered: false, percent: suggested.percent, suggested: null, result: null };
  const percent = bid.rate === null ? null : formatValuePercent(bid.rate);
  const won = bid.amount === null ? null : wonDigits(bid.amount);
  const isSame = suggested === null || isSameValue({ percent, won }, suggested);
  return {
    businessId,
    isEntered: true,
    percent,
    suggested: isSame ? null : suggested.percent,
    result:
      bid.result === null || bid.result.result === 'roster-pending'
        ? null
        : resultWord(bid.result).text
  };
}

/** 사업장을 계정에 등록한 차례로 세운다. 등록 목록을 못 읽었으면 준 차례 그대로다. */
export function inRegisteredOrder(
  businessIds: readonly string[],
  registered: readonly { readonly businessId: string }[]
): readonly string[] {
  const shown = new Set(businessIds);
  const inOrder = registered.flatMap(({ businessId }) =>
    shown.has(businessId) ? [businessId] : []
  );
  return inOrder.length === businessIds.length ? inOrder : businessIds;
}

/** @param businessIds 화면에 세울 사업장의 차례다. */
export function noticeValues(
  notice: LineNotice,
  suggestions: NoticeValueRowWire | null,
  businessIds: readonly string[]
): NoticeValues {
  // 결과가 나온 공고의 추천은 공고를 열어 명단과 함께 본다. 여기서는 넣은 값과 결과만 말한다.
  const row = notice.result === null ? suggestions : null;
  const values = businessIds.flatMap((businessId) => {
    const value = businessValue(businessId, notice, row);
    return value === null ? [] : [value];
  });
  const shown = new Set(values.map(({ businessId }) => businessId));
  const unopened =
    row?.businesses.filter(
      ({ businessId, cell }) => cell.state === 'not-opened' && !shown.has(businessId)
    ).length ?? 0;
  const [first] = values;
  if (first === undefined) return { kind: unopened > 0 ? 'unopened' : 'none' };
  return businessIds.length === 1
    ? { kind: 'one', value: first }
    : { kind: 'grid', values, unopened };
}

const RECOMMENDED: NoticeWord = { text: 'eatbid 추천', tone: 'eatbid' };

/** 학교 이름 줄의 오른쪽 끝에 설 말들이다. 사업장마다의 값이 아래에 서면 그 값이 무엇인지를 말하고, 값이 없는 까닭이 있으면 그 앞에 둔다. */
export function lineWords(
  notice: LineNotice,
  { kind }: NoticeValues,
  isMany: boolean
): readonly NoticeWord[] {
  const word = noticeWord(notice, isMany);
  if (kind !== 'grid') return word === null ? [] : [word];
  if (word === null) return [RECOMMENDED];
  const absent =
    notice.result === null && notice.bids.length > 0 ? absentWord(notice.valueState) : null;
  return absent === null ? [word] : [{ text: absent, tone: 'quiet' }, word];
}
