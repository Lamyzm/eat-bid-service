/**
 * @module 책임: 한 사업장이 한 공고에서 보일 값을 정한다. 넣었으면 실제로 넣은 값이 앞에 서고, 추천은 다르게 넣었을 때만 곁에 남으며, 복사하는 금액은 늘
 * 추천이다(PDR-0046 `넣은 값과 추천`). 홈, 공고 상세, 넣을 공고가 같은 판정을 쓴다. 값 없음의 낱말은 부르는 화면이 고른다.
 */
import { formatWon } from '@/shared/lib/number-format';

/** 비율은 `formatValuePercent`로 적은 글(`89.804%`), 금액은 쉼표도 단위도 없는 원(`5100868`)이다. */
export interface ValueText {
  readonly percent: string;
  readonly won: string;
}

/** 넣은 것은 확인했지만 비율이나 금액을 모르면 그 칸이 null이다. */
export interface EnteredValue {
  readonly percent: string | null;
  readonly won: string | null;
}

export type OfferState =
  | { readonly kind: 'value'; readonly value: ValueText }
  /** 이용권이 없어 서버가 주지 않은 값이다. */
  | { readonly kind: 'locked' }
  /** 드릴 값인데 아직 없거나 읽지 못했다. 값을 내지 않는 공고(`none`)와 섞으면 빠진 사업장이 보이지 않는다. */
  | { readonly kind: 'not-computed' }
  /** 하한율 때문에 내지 않는 공고는 그 까닭을 화면이 말한다. 그 밖의 까닭은 모른다. */
  | { readonly kind: 'none'; readonly byFloorRate: boolean };

export interface OwnValue {
  readonly entered: EnteredValue | null;
  readonly offer: OfferState;
}

export type AbsentReason = 'outside-pass' | 'not-computed' | 'not-offered';

export interface CopyTarget {
  /** 입력 칸에 그대로 붙일 수 있는 숫자다. */
  readonly digits: string;
  readonly text: string;
}

export interface OwnFace {
  readonly isEntered: boolean;
  readonly main:
    | { readonly kind: 'value'; readonly percent: string }
    | { readonly kind: 'absent'; readonly reason: AbsentReason }
    /** 넣었는데 비율을 모른다. 추천을 넣은 값처럼 세우지 않는다. */
    | { readonly kind: 'unknown' };
  /** 보이는 값의 금액이다. */
  readonly amount: string | null;
  /** 넣은 값과 다른 추천이다. 넣은 값을 모르면 같은지도 모르므로 추천을 그대로 둔다. */
  readonly other: { readonly percent: string; readonly amount: string } | null;
  readonly isSame: boolean;
  /** 마감이 지났거나 추천이 없으면 null이다. */
  readonly copy: CopyTarget | null;
}

/** 추천은 원 단위로 맞춘 금액이라 추천대로 넣어도 %의 끝자리가 다를 수 있다. 보이는 글이 같거나 금액이 같으면 같은 값이다. */
export function isSameValue(entered: EnteredValue, offer: ValueText): boolean {
  return entered.percent === offer.percent || entered.won === offer.won;
}

/** 넣은 값과 다른 추천이다. */
export function otherOffer({ entered, offer }: OwnValue): ValueText | null {
  return entered === null || offer.kind !== 'value' || isSameValue(entered, offer.value)
    ? null
    : offer.value;
}

function absentReason(offer: Exclude<OfferState, { kind: 'value' }>): AbsentReason {
  switch (offer.kind) {
    case 'locked':
      return 'outside-pass';
    case 'not-computed':
      return 'not-computed';
    case 'none':
      return 'not-offered';
  }
}

function mainOf({ entered, offer }: OwnValue): OwnFace['main'] {
  if (entered !== null)
    return entered.percent === null
      ? { kind: 'unknown' }
      : { kind: 'value', percent: entered.percent };
  return offer.kind === 'value'
    ? { kind: 'value', percent: offer.value.percent }
    : { kind: 'absent', reason: absentReason(offer) };
}

const wonText = (won: string | null) => (won === null ? null : formatWon(won));

/** @param biddable 아직 넣을 수 있다. 마감이 지난 금액은 넣을 데가 없어 복사를 두지 않는다. */
export function ownFace(own: OwnValue, biddable: boolean): OwnFace {
  const { entered, offer } = own;
  const offered = offer.kind === 'value' ? offer.value : null;
  const other = otherOffer(own);
  return {
    isEntered: entered !== null,
    main: mainOf(own),
    amount: wonText(entered === null ? (offered?.won ?? null) : entered.won),
    other: other === null ? null : { percent: other.percent, amount: formatWon(other.won) },
    isSame: entered !== null && offered !== null && other === null,
    copy:
      biddable && offered !== null ? { digits: offered.won, text: formatWon(offered.won) } : null
  };
}

export function floorRateReason(floorRate: string | null): string {
  return `하한율 ${Number(floorRate ?? '88')}% 공고는 값이 없어요`;
}

/** 넣은 값 곁에 추천이 없는 까닭이다. 까닭을 모르면 말하지 않는다. */
export function offerNote(offer: OfferState, floorRate: string | null): string | null {
  switch (offer.kind) {
    case 'value':
      return '추천과 같은 값';
    case 'none':
      return offer.byFloorRate ? floorRateReason(floorRate) : null;
    case 'locked':
      return '이용권이 있으면 추천을 볼 수 있어요';
    case 'not-computed':
      return '추천은 아직 계산 전이에요';
  }
}
