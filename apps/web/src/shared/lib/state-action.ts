/** @module 책임: 상태 사전 항목에서 할 일 종류로 단추 글을 꺼낸다. 사전에 없는 단추를 화면이 지어내지 않게 한 곳에서 막는다. */
import { CUSTOMER_STATES, type CustomerStateCode, type StateActionKind } from '@eatbid/state-words';

/**
 * 사전에 그 단추가 없으면 렌더가 아니라 시험에서 드러나야 하므로 던진다. 단추 글을 화면에 따로 적어 두면 사전과 화면이 다른 말을
 * 하게 된다(state-words §1 결정 7).
 */
export function stateActionLabel(code: CustomerStateCode, kind: StateActionKind): string {
  const action = CUSTOMER_STATES[code].actions.find((candidate) => candidate.kind === kind);
  if (action === undefined) throw new Error(`상태 ${code}에 ${kind} 단추가 없다`);
  return action.label;
}
