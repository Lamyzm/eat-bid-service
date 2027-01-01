/** @module 책임: 누가 맡았고 누가 통화 중인지에서, 담당자 칸에 적을 것과 지금 내가 이 업체에 할 수 있는 일을 정한다(#1689). */
import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';
import { dateText } from '@/shared/lib/kst-text';

type Callers = OperatorCallListV1Response['callers'];

export function callerName(callers: Callers, principalId: string): string {
  return callers.find((caller) => caller.principalId === principalId)?.name ?? '이름 없는 담당자';
}

export type Holder =
  | { readonly kind: 'on-call'; readonly name: string; readonly mine: boolean }
  | {
      readonly kind: 'held';
      readonly name: string;
      readonly mine: boolean;
      /** `1월 4일까지 맡음`. */
      readonly through: string;
    }
  | { readonly kind: 'open' }
  /** 전화하지 않을 업체라 아무도 맡지 않는다. */
  | { readonly kind: 'closed' };

export function isMine(holder: Holder): boolean {
  return (holder.kind === 'held' || holder.kind === 'on-call') && holder.mine;
}

/** 통화하기 전에 해야 할 일이다. `ready`는 번호가 있고 막는 사람이 없는 것이다. */
export type NextStep =
  /** 내가 통화 중이다. 창을 닫았거나 다른 화면을 보고 온 것이라 그 통화로 돌아간다. */
  | { readonly kind: 'resume'; readonly callId: string }
  | { readonly kind: 'declined' }
  | { readonly kind: 'on-call'; readonly name: string }
  | { readonly kind: 'take-over'; readonly name: string }
  | { readonly kind: 'add-phone' }
  | { readonly kind: 'ready' };

interface Viewer {
  readonly me: string;
  readonly callers: Callers;
}

type Standing = Pick<OperatorCallFirm, 'declined' | 'holder' | 'openCall' | 'phone'>;

export function holderOf(firm: Standing, { me, callers }: Viewer): Holder {
  if (firm.openCall !== null) {
    const { principalId } = firm.openCall;
    return { kind: 'on-call', name: callerName(callers, principalId), mine: principalId === me };
  }
  if (firm.declined) return { kind: 'closed' };
  if (firm.holder === null) return { kind: 'open' };
  const { principalId, throughOn } = firm.holder;
  return {
    kind: 'held',
    name: callerName(callers, principalId),
    mine: principalId === me,
    through: `${dateText(throughOn)}까지 맡음`
  };
}

/** 앞의 까닭이 뒤의 것을 막는다. 번호를 적어도 다른 사람이 맡은 업체면 넘겨받기가 먼저다. */
export function nextStepOf(firm: Standing, viewer: Viewer): NextStep {
  const { me, callers } = viewer;
  if (firm.openCall?.principalId === me) return { kind: 'resume', callId: firm.openCall.callId };
  if (firm.declined) return { kind: 'declined' };
  if (firm.openCall !== null) {
    return { kind: 'on-call', name: callerName(callers, firm.openCall.principalId) };
  }
  if (firm.holder !== null && firm.holder.principalId !== me) {
    return { kind: 'take-over', name: callerName(callers, firm.holder.principalId) };
  }
  return firm.phone === null ? { kind: 'add-phone' } : { kind: 'ready' };
}
