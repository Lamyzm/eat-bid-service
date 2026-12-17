/**
 * @module 책임: 함께 넣은 고객 use case 결과를 공개 응답(상대 한 줄·할 일 요약·고객 화면 판·업체 화면 판·공고 목록)으로 옮긴다(#707, #712). bigint는 10진 문자열,
 * 시각은 UTC 텍스트, 날은 KST 날 텍스트다.
 */
import type {
  OperatorCustomerSharedCustomersV1Response,
  OperatorFirmSharedCustomersV1Response,
  OperatorSharedAttemptsV1Response,
  OperatorSharedCounterpart,
  OperatorSharedSummary,
} from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { SharedAttemptRecord, SharedBasisRecord } from "../../../procurement/application/shared-customer-reader";
import type { FirmSharedBoardView } from "../../application/operator-firm-shared-customers";
import type {
  SharedBusinessView,
  SharedCounterpartView,
  SharedSummaryView,
  SharedWindowView,
} from "../../application/operator-shared-customers";

function counterpart(view: SharedCounterpartView): OperatorSharedCounterpart {
  return {
    customer: { workspaceId: bigintText(view.workspaceId), name: view.name, standing: view.standing },
    registeredBusinessId: bigintText(view.registeredBusinessId),
    businessNumber: view.businessNumber,
    label: view.label,
    sharedCount: view.sharedCount,
    ownAttemptCount: view.ownAttemptCount,
    counterpartAttemptCount: view.counterpartAttemptCount,
    ownBasis: view.ownBasis,
    counterpartBasis: view.counterpartBasis,
    lastSharedOn: view.lastSharedOn.toString(),
  };
}

export function toOperatorSharedSummary(view: SharedSummaryView): OperatorSharedSummary {
  if (view.state === "uncountable") return view;
  return {
    state: "counted",
    top: view.top === null ? null : counterpart(view.top),
    otherCount: view.otherCount,
    uncountableCount: view.uncountableCount,
  };
}

function windowText(view: SharedWindowView) {
  return { fromMonth: view.fromMonth, throughMonth: view.throughMonth };
}

function uncountable(view: SharedBusinessView["uncountableCounterparts"][number]) {
  return {
    customer: { workspaceId: bigintText(view.workspaceId), name: view.name, standing: view.standing },
    registeredBusinessId: bigintText(view.registeredBusinessId),
    businessNumber: view.businessNumber,
  };
}

function business(view: SharedBusinessView) {
  return {
    registeredBusinessId: bigintText(view.registeredBusinessId),
    basis: view.basis,
    attemptCount: view.attemptCount,
    counterparts: view.counterparts.map(counterpart),
    counterpartCount: view.counterpartCount,
    uncountableCounterparts: view.uncountableCounterparts.map(uncountable),
    uncountableCount: view.uncountableCount,
  };
}

export function toOperatorCustomerSharedCustomersResponse(view: {
  readonly window: SharedWindowView;
  readonly businesses: readonly SharedBusinessView[];
}): OperatorCustomerSharedCustomersV1Response {
  return { asOf: instantText(view.window.asOf), window: windowText(view.window), businesses: view.businesses.map(business) };
}

export function toOperatorFirmSharedCustomersResponse(
  supplierPartyId: bigint,
  view: FirmSharedBoardView,
): OperatorFirmSharedCustomersV1Response {
  return {
    asOf: instantText(view.window.asOf),
    window: windowText(view.window),
    firm: {
      supplierPartyId: bigintText(supplierPartyId),
      // 업체 쪽은 늘 eaT 명단의 투찰로 센다. 넣을 지역이 없다.
      basis: "bids",
      attemptCount: view.attemptCount,
      counterparts: view.counterparts.map(counterpart),
      counterpartCount: view.counterpartCount,
      uncountableCounterparts: view.uncountableCounterparts.map(uncountable),
      uncountableCount: view.uncountableCount,
    },
  };
}

export function toOperatorSharedAttemptsResponse(view: {
  readonly window: SharedWindowView;
  readonly basis: SharedBasisRecord | null;
  readonly byArea: boolean;
  readonly total: number;
  readonly rows: readonly SharedAttemptRecord[];
}): OperatorSharedAttemptsV1Response {
  return {
    asOf: instantText(view.window.asOf),
    window: windowText(view.window),
    basis: view.basis,
    byArea: view.byArea,
    total: view.total,
    attempts: view.rows.map((row) => ({
      auctionAttemptId: bigintText(row.auctionAttemptId),
      openedAt: instantText(row.openedAt),
      organizationLabel: row.organizationLabel,
      displayBidNo: row.displayBidNo,
      title: row.title,
    })),
  };
}
