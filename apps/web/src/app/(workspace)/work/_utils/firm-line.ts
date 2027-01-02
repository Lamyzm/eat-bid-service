/** @module 책임: 공고 한 줄에서 사업장 하나의 줄을 찾고, 금액 자리에 적을 글과 복사한 금액의 이름을 정한다. 금액을 적을 수 없으면 그 까닭이 선다. */
import type { OwnFace, OwnValue } from '@/entities/own-value/utils/own-value';

import { absentText } from './absent-text';
import type { NoticeOwn, OwnLine } from './notice-own';

/** @param businessId 등록한 사업장이 없는 계정은 null이다. 그 계정의 한 줄에도 사업장이 없다. 다른 사업장의 줄로 대신하지 않는다. */
export function lineOf(
  { lines }: Extract<NoticeOwn, { kind: 'ready' }>,
  businessId: string | null
): OwnLine | undefined {
  return lines.find((line) => line.businessId === businessId);
}

/** 복사한 것의 이름이다. 사업장과 금액이 들어 있어, 사업장을 바꾸거나 값이 새로 오면 그 자리에 `복사됨`이 남지 않는다. */
export const copyName = (noticeId: string, businessId: string | null, digits: string): string =>
  `${noticeId} ${businessId ?? ''} ${digits}`;

/** 이 공고에서 복사한 것만 준다. 수백 줄 가운데 복사한 줄과 앞서 복사한 줄만 다시 그린다. */
export const copiedIn = (copied: string | null, noticeId: string): string | null =>
  copied?.startsWith(`${noticeId} `) === true ? copied : null;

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
