/**
 * @module 책임: 고른 사업장의 큰 값 자리에 세울 글 — 무엇의 값인지, 큰 비율이나 낱말, 금액과 그 까닭, 복사할 금액, 아래의 한 줄 — 을 정한다. 어느 값이 앞에 서는지는
 * `ownFace`가 정하고, `eatbid 추천`과 값 없음의 낱말은 부르는 화면이 준다.
 */
import {
  floorRateReason,
  offerNote,
  ownFace,
  type AbsentReason,
  type CopyTarget,
  type OwnValue
} from './own-value';

export interface OfferWords {
  /** 추천을 부르는 이름이다(`eatbid 추천`). */
  readonly offer: string;
  readonly absent: Readonly<Record<AbsentReason, string>>;
  /** 값이 없는 낱말 곁에 적을 까닭이다. 하한율 때문이면 그 까닭이 먼저다. */
  readonly why?: Partial<Readonly<Record<AbsentReason, string>>>;
}

export interface OfferFace {
  readonly head: string;
  readonly main:
    | { readonly kind: 'value'; readonly text: string; readonly isOffer: boolean }
    /** 이용권이 없어 가린 값이다. 글은 읽기 도구에 말할 까닭이고, 화면에는 흐린 자리값이 선다. */
    | { readonly kind: 'locked'; readonly text: string }
    | { readonly kind: 'word'; readonly text: string };
  /** 금액이 없으면 그 자리에 까닭이 선다. */
  readonly amount: string | null;
  readonly reason: string | null;
  readonly copy: CopyTarget | null;
  /** 큰 값 아래의 한 줄이다. */
  readonly below:
    | { readonly kind: 'offer'; readonly percent: string; readonly amount: string }
    | { readonly kind: 'note'; readonly text: string }
    | null;
}

export function offerFace(
  own: OwnValue,
  {
    isTinted,
    biddable,
    floorRate,
    words,
    blursLocked = false
  }: {
    /** 추천에 제 색을 입힌다. 넣은 값과 추천이 한 화면에 섞일 때 쓴다. */
    readonly isTinted: boolean;
    /** 아직 넣을 수 있다. 마감이 지난 금액은 넣을 데가 없어 복사를 두지 않는다. */
    readonly biddable: boolean;
    readonly floorRate: string | null;
    readonly words: OfferWords;
    /** 이용권이 없는 값을 낱말 대신 흐린 그림으로 세운다. 이용권 안내가 같은 화면에 있을 때 쓴다. */
    readonly blursLocked?: boolean;
  }
): OfferFace {
  const { isEntered, main, amount, other, copy } = ownFace(own, biddable);
  const note = isEntered ? offerNote(own.offer, floorRate) : null;
  return {
    head: isEntered ? '넣은 값' : words.offer,
    main: mainOf(main, { isOffer: !isEntered && isTinted, words, blursLocked }),
    amount: isEntered ? (amount ?? '넣은 금액 모름') : amount,
    reason:
      main.kind !== 'absent'
        ? null
        : own.offer.kind === 'none' && own.offer.byFloorRate
          ? floorRateReason(floorRate)
          : (words.why?.[main.reason] ?? null),
    copy,
    below:
      other !== null
        ? { kind: 'offer', ...other }
        : note === null
          ? null
          : { kind: 'note', text: note }
  };
}

function mainOf(
  main: ReturnType<typeof ownFace>['main'],
  {
    isOffer,
    words,
    blursLocked
  }: {
    readonly isOffer: boolean;
    readonly words: OfferWords;
    readonly blursLocked: boolean;
  }
): OfferFace['main'] {
  switch (main.kind) {
    case 'value':
      return { kind: 'value', text: main.percent, isOffer };
    case 'absent':
      return {
        kind: blursLocked && main.reason === 'outside-pass' ? 'locked' : 'word',
        text: words.absent[main.reason]
      };
    case 'unknown':
      return { kind: 'word', text: '넣음' };
  }
}
