/** @module 책임: 계정이 지금 든 자리와, 공고 하나가 그 자리에 열리는지의 판정을 소유한다(ADR 0153 결정 1). */
import { seatAreasOfNotice } from "@eatbid/domain";

/**
 * 계정이 지금 든 자리의 지역이다. `every-area`는 화면 속도를 재는 점검 계정(ADR 0151)이다. 고객이 아니라 자리에 넣지 않으므로 자리로 거르지 않는다.
 * 자리가 하나도 없는 고객은 `areas`의 빈 목록이고 어느 공고도 열리지 않는다.
 */
export type AccountSeatAreas =
  | { readonly kind: "every-area" }
  | { readonly kind: "areas"; readonly areaCodes: readonly string[] };

/**
 * 공고가 이 계정의 자리에 열리는가다. 품목과 지난 투찰은 보지 않는다. 지역 코드가 없는 공고는 어느 지역에 열리는지 모르므로 열린 것으로 치지 않는다
 * (AGENTS 3, ADR 0153 결정 7).
 */
export function opensInSeats(noticeAreaCodes: readonly string[], seats: AccountSeatAreas): boolean {
  if (seats.kind === "every-area") return true;
  const areas = seatAreasOfNotice(noticeAreaCodes, seats.areaCodes);
  return areas.kind === "known" && areas.seatAreaCodes.length > 0;
}
