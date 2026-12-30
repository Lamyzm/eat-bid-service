/** @module 책임: 계약의 금액 글(`8578730.00`)을 원 단위로 보인다. 전 단위가 0일 때만 떼고, 0이 아니면 그대로 보인다. */
import { formatWon } from '@/shared/lib/number-format';

/** 입력 칸에 그대로 붙일 수 있는 숫자다. 쉼표도 단위도 없다(`8578730`). */
export function wonDigits(amount: string): string {
  return amount.replace(/\.0+$/, '');
}

export function wonText(amount: string): string {
  return formatWon(wonDigits(amount));
}
