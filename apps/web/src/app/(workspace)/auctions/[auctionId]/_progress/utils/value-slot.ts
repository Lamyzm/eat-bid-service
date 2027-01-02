/** @module 책임: 명단이 나오기 전이나 유찰된 공고의 첫 칸에서 둘째 자리에 무엇이 설지 — 고른 사업장의 값, 재공고, 사업장을 못 읽었다는 말 — 를 하나로 고른다. */
import type { OfferFace } from '@/entities/own-value/utils/offer-face';

import type { Rebid } from './rebid';

export type ValueSlot =
  | { readonly kind: 'offer'; readonly name: string; readonly face: OfferFace }
  | { readonly kind: 'rebid'; readonly rebid: Rebid }
  | { readonly kind: 'read-failed' }
  | { readonly kind: 'none' };

export function valueSlot(input: {
  readonly failed: boolean;
  readonly name: string | null;
  readonly offer: OfferFace | null;
  readonly rebid: Rebid | null;
  readonly unread: boolean;
}): ValueSlot {
  const { failed, name, offer, rebid, unread } = input;
  // 유찰된 공고에는 이번에 넣을 값이 없다. 그 자리에는 재공고가 선다.
  if (!failed && name !== null && offer !== null) return { kind: 'offer', name, face: offer };
  if (rebid !== null) return { kind: 'rebid', rebid };
  return { kind: unread ? 'read-failed' : 'none' };
}
