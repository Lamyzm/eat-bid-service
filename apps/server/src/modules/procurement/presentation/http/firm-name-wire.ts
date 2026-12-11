/**
 * @module 책임: 다른 업체 이름을 싣는 응답 다섯(명단·기관 장부·분석 이력·지역 분석 업체·둘러보기 낙찰 업체)이 공개 판정을 같은 꼴로 옮기게 한다 — 가린 업체는 이름과 ID를 함께 비우고, 상태 칸은
 * 요청이 `include=name-state`로 물었을 때만 싣는다(ADR 0099 결정 6·7, #681).
 */
import type { FirmNameState, FirmNameView } from "../../application/firm-name-disclosure";

/**
 * 이 업체를 응답에 실을지와 실을 상태 칸이다. ID만 비우고 이름을 남기거나 그 반대로 하면 다른 칸으로 다시 이어 볼 수 있으므로
 * presenter는 `shown` 하나로 이름·ID를 함께 정한다.
 */
export function firmNameVerdict(
  view: FirmNameView,
  supplierPartyId: bigint | null,
): { readonly shown: boolean; readonly stateField: { readonly nameState?: FirmNameState } } {
  const state = view.disclosure.stateOf(supplierPartyId);
  return { shown: state === "shown", stateField: view.includeState ? { nameState: state } : {} };
}
