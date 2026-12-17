/**
 * @module 책임: 다시 계산한 성적의 결론 표지와 그 아래 한 문장, 영업 준비 글을 서버 판정에서 고른다(#444, #1041). 판정은 서버가 선정
 * 모델 줄로 한 번 내리고, 여기서는 표지 갈래와 배수 문장의 꼴만 정한다.
 */
import type { Verdict } from '@/entities/auction-ledger/utils/ledger-score';
import { groupDigits } from '@/shared/lib/number-format';

export const SALES_TEXT = {
  works: '먹힘',
  'not-working': '안 먹힘',
  undecided: '판단 불가'
} as const;

/** 두 건수의 배수를 소수 첫째로 반올림해 낸다. 1.0배 이하나 분모 0이면 null이다. */
function ratioText(top: number, bottom: number): string | null {
  if (bottom === 0) return null;
  // 정수 건수끼리 반올림한다(부동소수 꼬리 없이). 15 ÷ 9 = 1.67 → 1.7배.
  const tenths = Math.floor((top * 20 + bottom) / (bottom * 2));
  // 1.0배는 차이를 말하지 못한다. 표지는 금액 기대로, 배수는 재생 건수로 정해 둘이 이렇게 가까울 수 있다.
  if (tenths <= 10) return null;
  return `${Math.floor(tenths / 10)}.${tenths % 10}배`;
}

export function verdictOf(verdict: { readonly mark: string; readonly auctions: number }): Verdict {
  switch (verdict.mark) {
    case 'beats':
      return { kind: 'eatbid-better' };
    case 'falls-short':
      return { kind: 'mine-better' };
    case 'similar':
      return { kind: 'similar' };
    default:
      return { kind: 'not-yet', notices: verdict.auctions };
  }
}

/**
 * 표지 아래 한 문장이다. 선정 모델과 실제를 같은 달로 견준다. `비슷해요`에는 문장을 두지 않는다 — 평균이 한쪽으로 기울어도 운으로 생길
 * 수 있는 폭이라는 뜻이라 "거의 같다"고 말하면 틀린다(#465 Q5). 배수가 표지와 반대 방향이면 문장을 두지 않는다.
 */
export function headlineOf(
  verdict: Verdict,
  verdictMonths: number,
  name: string,
  ours: number,
  mine: number
): string | null {
  // 문장에 두 건수를 함께 적는다. 바로 아래 줄의 숫자와 같아서 손님이 계산기로 나눠도 같은 배수가 나온다(#1041 총괄 지적).
  switch (verdict.kind) {
    case 'eatbid-better': {
      const ratio = ours > mine ? ratioText(ours, mine) : null;
      return ratio === null
        ? null
        : `${name} 값 낙찰 ${groupDigits(ours)}건은 실제 낙찰 ${groupDigits(mine)}건의 ${ratio}예요`;
    }
    case 'mine-better': {
      const ratio = mine > ours ? ratioText(mine, ours) : null;
      return ratio === null
        ? null
        : `실제 낙찰 ${groupDigits(mine)}건은 ${name} 값 낙찰 ${groupDigits(ours)}건의 ${ratio}예요`;
    }
    case 'not-yet':
      // 까닭은 서버가 센 달 수로 가른다. 공고 수 문턱을 화면이 다시 들지 않는다.
      return verdictMonths < 3
        ? '공고를 넣은 달이 석 달도 안 돼서 아직 알 수 없어요'
        : `공고가 ${groupDigits(verdict.notices)}건뿐이라 아직 알 수 없어요`;
    case 'similar':
    case 'same':
      return null;
  }
}
