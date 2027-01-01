/**
 * @module 책임: 주소의 통화에 내가 결과를 남길 수 있는지 정한다. 이미 결과를 남긴 통화와 다른 담당자의 통화를 다시 쓰지 않게 한다(#1693).
 */
import type { OperatorCallResult, OperatorCallSheetV1Response } from '@/api/operator-calls';
import { callerName } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';

export type CallAccess =
  /** 통화 중이거나, 결과를 남기지 않고 나온 내 통화다. */
  | { readonly kind: 'open' }
  | { readonly kind: 'recorded'; readonly result: OperatorCallResult }
  | { readonly kind: 'others'; readonly name: string };

type Sheet = Pick<OperatorCallSheetV1Response, 'me' | 'callers' | 'calls' | 'firm'>;

export function callAccess(sheet: Sheet, callId: string): CallAccess {
  const { openCall } = sheet.firm;
  const call =
    openCall?.callId === callId
      ? { principalId: openCall.principalId, result: null }
      : sheet.calls.find((ended) => ended.callId === callId);
  // 오래 열어 둔 통화는 어느 쪽에도 실리지 않는다. 적던 결과를 남길 수 있게 열어 두고, 남길 수 없는 통화면 저장할 때 서버가 알려 준다.
  if (call === undefined) return { kind: 'open' };
  if (call.principalId !== sheet.me) {
    return { kind: 'others', name: callerName(sheet.callers, call.principalId) };
  }
  return call.result === null ? { kind: 'open' } : { kind: 'recorded', result: call.result };
}
