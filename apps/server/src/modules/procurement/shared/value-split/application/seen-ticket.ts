/**
 * @module 책임: 화면 장부의 줄이 이 계정의 사업장이 받은 번호를 보인 줄인지 정한다(ADR 0156 결정 2). 공고 상세의 `그때 받은 값`과 지난 공고의 값이 같은
 * 규칙을 쓴다.
 *
 * 번호는 같은 공고를 연 다른 고객의 요청으로도 정해진다. 그래서 번호가 있다는 것만으로 이 계정이 봤다고 하지 않는다.
 */
import type { BaseRelativeBidRate } from "@eatbid/domain";

import type { AssignedValueMethod } from "../../../application/decide-business-value";
import { isSplitMethodVersion } from "../domain/plan-tickets";

/** 묻는 계정의 화면이 보인 값 한 줄이다. 업체로 이어지지 않은 사업장의 값과 계정 전체에 보인 전국 규칙 값은 업체가 없다. */
export interface SeenLine {
  readonly supplierPartyId: bigint | null;
  readonly method: string;
  readonly methodVersion: string;
  readonly baseRelativeRate: BaseRelativeBidRate;
}

interface TicketValue {
  readonly method: AssignedValueMethod;
  readonly baseRelativeRate: BaseRelativeBidRate;
}

/**
 * 한 공고에서 사업장마다 비율이 달라, 업체가 없는 줄도 비율로 누구의 것인지 안다(`ledgerEntryOf`). 업체로 이어지기 전에 본 번호의 줄은 나중에 사업장이 업체로
 * 이어져도 업체가 비어 있다.
 */
export function isSeenTicket(line: SeenLine, ticket: TicketValue, supplierPartyId: bigint | null): boolean {
  return showsTicket(line, ticket) && (line.supplierPartyId === null || line.supplierPartyId === supplierPartyId);
}

/**
 * 이 계정의 화면이 이 공고에서 번호를 하나라도 보였는가. `tickets`는 이 계정의 사업장들이 받은 번호다. 아니면 그 번호는 다른 고객이 공고를 열어 정해진 것으로
 * 본다. 계정 전체에 보인 전국 규칙 줄은 사업장의 번호를 봤다는 기록이 아니라서, 비율이 번호와 같아도 세지 않는다.
 */
export function hasSeenAnyTicket(lines: readonly SeenLine[], tickets: readonly TicketValue[]): boolean {
  return tickets.some((ticket) => lines.some((line) => showsTicket(line, ticket) && !isAccountNational(line)));
}

/**
 * 계정 전체에 보인 전국 규칙 줄이다. 전국 규칙 1순위를 그대로 받은 번호의 줄도 이 줄과 똑같아 구분할 수 없다(`ledgerEntryOf`). 업체로 이어지지 않은 사업장
 * 하나가 받은 그 밖의 번호도 업체가 비지만 판이 다르다.
 */
export function isAccountNational({ supplierPartyId, method, methodVersion }: Pick<SeenLine, "supplierPartyId" | "method" | "methodVersion">): boolean {
  return supplierPartyId === null && method === "national-rule" && !isSplitMethodVersion(methodVersion);
}

function showsTicket(line: SeenLine, ticket: TicketValue): boolean {
  return line.method === ticket.method && line.baseRelativeRate === ticket.baseRelativeRate;
}
