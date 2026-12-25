/**
 * @module 책임: 두 투찰값(기초금액 대비 %와 원 금액)의 차이를 화면에 보이는 자릿수 그대로 빼서 글로 옮기는 규칙을 소유한다. 큰 값, 맞대는 값과
 * 차이가 한 화면에 함께 있어, 사장님이 손으로 빼도 같은 숫자가 나와야 한다.
 */
import { formatWon } from './value-format';

/** 원 단위 숫자 글자와 기초금액 대비 % 글자다. %는 소수 몇 자리든 받는다. */
export interface RatedAmount {
  readonly rate: string;
  readonly amount: string;
}

/** 소수 셋째 자리에서 버린 %를 정수로 옮긴다(`88.4635` → 88463). eaT가 칸 옆에 보이는 자릿수와 같다. */
export function milliRate(rate: string): number {
  const [whole = '0', fraction = ''] = rate.split('.');
  return Number(`${whole}${fraction.padEnd(3, '0').slice(0, 3)}`);
}

/** 늘 소수 셋째 자리까지 쓴 %다(`88.78` → `88.780`). 여러 값을 나란히 놓는 자리에서 자릿수를 맞춘다. */
export function fixedRate(rate: string): string {
  return milliText(milliRate(rate));
}

function milliText(milli: number): string {
  return `${Math.floor(milli / 1000)}.${String(milli % 1000).padStart(3, '0')}`;
}

const wholeWon = (amount: string): bigint => BigInt(amount.split('.')[0] ?? '0');

export interface ValueGap {
  readonly side: 'above' | 'below' | 'same';
  /** `0.956%p`다. 보이는 자릿수에서 같으면 null이고, 그때는 원 차이만 말한다. */
  readonly points: string | null;
  /** `37,865원`이다. */
  readonly won: string;
}

/** `value`가 `other`보다 얼마나 높거나 낮은지다. 위아래는 원 금액으로 정한다 — %가 셋째 자리까지 같아도 금액은 다를 수 있다. */
export function valueGap(value: RatedAmount, other: RatedAmount): ValueGap {
  const won = wholeWon(value.amount) - wholeWon(other.amount);
  const points = Math.abs(milliRate(value.rate) - milliRate(other.rate));
  return {
    side: won === 0n ? 'same' : won > 0n ? 'above' : 'below',
    points: points === 0 ? null : `${milliText(points)}%p`,
    won: `${formatWon(String(won < 0n ? -won : won))}원`,
  };
}
