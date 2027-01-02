/** @module 책임: 통화 화면의 왼쪽 칸에서 지금 할 것 하나를 정한다. 통화 결과를 적지 않으면 대본이고, 대본이 없으면 그렇게 알린다(#1693). */
import type { OperatorCallScript } from '@/api/operator-calls';

/** 왼쪽 칸에서 대본 쪽을 보는지, 통화 결과를 적는지다. */
export type CallSide = 'talk' | 'result';

export type CallStage =
  | { readonly kind: 'result' }
  | { readonly kind: 'no-script' }
  | { readonly kind: 'talk'; readonly script: OperatorCallScript };

export function callStage(side: CallSide, script: OperatorCallScript | null): CallStage {
  if (side === 'result') return { kind: 'result' };
  return script === null ? { kind: 'no-script' } : { kind: 'talk', script };
}
