/** @module 책임: 통화 화면의 왼쪽 칸에서 지금 할 것 하나를 정한다. 번호 출처가 비어 있으면 대본보다 먼저 고르게 한다(#1693). */
import type { OperatorCallFirm, OperatorCallScript } from '@/api/operator-calls';

/** 왼쪽 칸에서 대본 쪽을 보는지, 통화 결과를 적는지다. */
export type CallSide = 'talk' | 'result';

type Phone = NonNullable<OperatorCallFirm['phone']>;

export type CallStage =
  | { readonly kind: 'result' }
  | { readonly kind: 'phone-source'; readonly phone: Phone }
  | { readonly kind: 'no-script' }
  | { readonly kind: 'talk'; readonly script: OperatorCallScript };

export function callStage(
  side: CallSide,
  phone: Phone | null,
  script: OperatorCallScript | null
): CallStage {
  if (side === 'result') return { kind: 'result' };
  if (phone !== null && phone.source === null) return { kind: 'phone-source', phone };
  return script === null ? { kind: 'no-script' } : { kind: 'talk', script };
}
