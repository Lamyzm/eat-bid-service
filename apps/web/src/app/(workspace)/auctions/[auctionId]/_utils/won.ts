/** @module 책임: 계약의 금액 글(`8578730.00`)을 원 단위로 보인다. 전 단위가 0일 때만 떼고, 0이 아니면 그대로 보인다. */
import { formatWon } from '@/shared/lib/number-format';

export function wonText(amount: string): string {
  return formatWon(amount.replace(/\.0+$/, ''));
}
