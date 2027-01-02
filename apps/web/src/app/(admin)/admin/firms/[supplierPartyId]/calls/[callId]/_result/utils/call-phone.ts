/**
 * @module 책임: 이 통화로 건 번호가 지금도 적혀 있는지 정한다. 통화하는 사이 바뀐 번호는 결과를 저장해도 지우지 않으므로, 지운다고 알리지 않게 한다(#1693).
 */
import { Temporal } from '@eatbid/domain';

import type { OperatorCallSheetV1Response } from '@/api/operator-calls';

/** `replaced`는 통화를 시작한 뒤에 바뀐 번호다. */
export type CallPhone = 'none' | 'dialled' | 'replaced';

type Sheet = {
  readonly firm: Pick<OperatorCallSheetV1Response['firm'], 'phone' | 'openCall'>;
  readonly calls: readonly Pick<
    OperatorCallSheetV1Response['calls'][number],
    'callId' | 'startedAt'
  >[];
};

export function callPhone({ firm: { phone, openCall }, calls }: Sheet, callId: string): CallPhone {
  if (phone === null) return 'none';
  const call =
    openCall?.callId === callId ? openCall : calls.find((ended) => ended.callId === callId);
  // 오래 열어 둔 통화는 재료에 실리지 않아 시작한 때를 모른다. 대개 그대로인 번호라 건 번호로 본다.
  if (call === undefined) return 'dialled';
  return Temporal.Instant.compare(phone.updatedAt, call.startedAt) > 0 ? 'replaced' : 'dialled';
}
