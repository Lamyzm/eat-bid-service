/** @module 책임: 사업장별 목록의 금액 자리에 적을 글을 정한다. 금액을 적을 수 없으면 그 까닭이 선다. */
import type { OwnFace, OwnValue } from '@/entities/own-value/utils/own-value';

import { absentText } from '@/app/(workspace)/work/_utils/absent-text';

/** @param floor `하한율 88%`처럼 이 공고의 하한율을 적은 글이다. */
export function moneyText(
  { entered, offer }: OwnValue,
  { amount }: Pick<OwnFace, 'amount'>,
  floor: string
): string | null {
  if (amount !== null) return amount;
  if (entered !== null) return '넣은 금액 모름';
  if (offer.kind === 'locked') return absentText('outside-pass');
  return offer.kind === 'none' && offer.byFloorRate ? floor : null;
}
