/** @module 책임: 운영자 계정 자리 use case 결과를 공개 V1 응답으로 옮긴다(ADR 0152). */
import type { OperatorAccountSeatsV1Response, OperatorSeatAccount, OperatorSeatsV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { AccountSeatsView, SeatAccount, SeatsView } from "../../application/administer-account-seats";

function toAccount(account: SeatAccount): OperatorSeatAccount {
  return {
    accountSeatId: bigintText(account.accountSeatId),
    workspaceId: bigintText(account.workspaceId),
    name: account.name,
    active: account.active,
    addedAt: instantText(account.addedAt),
  };
}

export function toOperatorAccountSeatsResponse(view: AccountSeatsView): OperatorAccountSeatsV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    seats: view.seats.map((seat) => ({
      accountSeatId: bigintText(seat.accountSeatId),
      area: codeReferenceWire(seat.area),
      item: seat.item,
      addedAt: instantText(seat.addedAt),
      addedByPrincipalId: bigintText(seat.addedByPrincipalId),
      otherAccounts: seat.otherAccounts.map(toAccount),
    })),
    changes: view.changes.map((change) => ({
      kind: change.kind,
      area: codeReferenceWire(change.area),
      item: change.item,
      changedAt: instantText(change.changedAt),
      actorPrincipalId: bigintText(change.actorPrincipalId),
    })),
    changesTruncated: view.changesTruncated,
    asOf: instantText(view.asOf),
  };
}

/** 시도 `전체`의 공고 수는 물은 요청(`include=whole-sido`)에만 싣는다. 배포 사이의 옛 화면은 이 key를 모르는 strict schema로 읽는다. */
export function toOperatorSeatsResponse(view: SeatsView, withWholeSido: boolean): OperatorSeatsV1Response {
  return {
    areaGroups: view.areaGroups.map((group) => ({
      sido: codeReferenceWire(group.sido),
      areas: group.areas.map((area) => codeReferenceWire(area)),
    })),
    occupied: view.occupied.map((seat) => ({
      areaCodeValueId: bigintText(seat.areaCodeValueId),
      item: seat.item,
      accounts: seat.accounts.map(toAccount),
    })),
    auctionCounts: view.auctionCounts === null ? null : {
      period: { fromKst: view.auctionCounts.fromKst, throughKst: view.auctionCounts.throughKst },
      lineage: martBuildLineageWire(view.auctionCounts.lineage),
      areas: view.auctionCounts.areas.map(({ areaCodeValueId, auctionCount, wholeSido }) => ({
        areaCodeValueId: bigintText(areaCodeValueId),
        auctionCount,
        ...(withWholeSido
          ? { wholeSido: wholeSido === null ? null : { area: codeReferenceWire(wholeSido.area), auctionCount: wholeSido.auctionCount } }
          : {}),
      })),
    },
    asOf: instantText(view.asOf),
  };
}
