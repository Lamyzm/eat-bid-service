/**
 * @module 책임: 업체를 맡는 기한, 통화 중으로 보는 시간, 통화 결과마다 일어나는 일, 목록의 묶음 차례를 정한다(ADR 0158).
 *
 * 기한과 시간은 업체를 고르는 기준이 아니라 두 사람이 함께 쓰는 도구의 규칙이라 코드에 둔다. 시간이 지났다고 줄을 지우는 작업을 두지 않고 읽을 때마다
 * 여기서 가른다.
 */
import type { AuctionItemAtom, OperatorCallResult } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { kstDate, kstDateOf, type KstDate } from "../../../procurement/domain/kst-day";
import type { FirmPeriodTotals } from "../../../procurement/shared/firm-period/domain/firm-period-totals";
import { firmItems, seatKey } from "../../shared/listed-firms/domain/firm-standing";

/** 맡은 날이나 마지막으로 연락한 날에서 이만큼 지난 날까지 맡은 것으로 본다. */
const HOLD_DAYS = 3;
/** 창을 닫고 나가면 통화가 열린 채 남는다. 이만큼 지나면 통화 중으로 보지 않는다. */
const LIVE_CALL_HOURS = 1;

export interface FirmHold {
  readonly principalId: bigint;
  /** 맡은 시각과 그 사람이 마지막으로 연락한 시각 가운데 늦은 것이다. */
  readonly latestAt: Temporal.Instant;
}

export interface FirmHolder {
  readonly principalId: bigint;
  readonly throughOn: KstDate;
}

export interface OpenCall {
  readonly callId: bigint;
  readonly principalId: bigint;
  readonly startedAt: Temporal.Instant;
}

/** 지금 맡은 사람이다. 기한이 지났으면 null이다. */
export function holderAt(hold: FirmHold | null, asOf: Temporal.Instant): FirmHolder | null {
  if (hold === null) return null;
  const throughOn = kstDate(Temporal.PlainDate.from(kstDateOf(hold.latestAt)).add({ days: HOLD_DAYS }).toString());
  return kstDateOf(asOf) <= throughOn ? { principalId: hold.principalId, throughOn } : null;
}

/** 지금 통화 중인 것이다. 오래 열린 채 남은 통화면 null이다. */
export function liveCallAt(call: OpenCall | null, asOf: Temporal.Instant): OpenCall | null {
  if (call === null) return null;
  return Temporal.Instant.compare(asOf, call.startedAt.add({ hours: LIVE_CALL_HOURS })) < 0 ? call : null;
}

export interface CallResultEffects {
  /** 목록에서 빼고 내가 맡은 것을 푼다. */
  readonly leavesList: boolean;
  /** `dialled`는 통화를 시작할 때 있던 번호일 때만 지운다. 통화하는 사이 새로 적은 번호는 남긴다. `any`는 모든 출처의 번호를 지운다. */
  readonly clearsPhone: "none" | "dialled" | "any";
  /** 전화하지 않을 업체로 표시한다. */
  readonly declinesFirm: boolean;
}

export const CALL_RESULT_EFFECTS: Readonly<Record<OperatorCallResult, CallResultEffects>> = {
  "record-sent": { leavesList: true, clearsPhone: "none", declinesFirm: false },
  later: { leavesList: false, clearsPhone: "none", declinesFirm: false },
  "not-interested": { leavesList: true, clearsPhone: "none", declinesFirm: false },
  "no-answer": { leavesList: false, clearsPhone: "none", declinesFirm: false },
  "wrong-number": { leavesList: false, clearsPhone: "dialled", declinesFirm: false },
  refused: { leavesList: true, clearsPhone: "any", declinesFirm: true },
};

/** 업체가 주로 넣는 지역과 품목이다. */
export interface FirmSeat {
  readonly areaCodeValueId: bigint;
  readonly items: readonly AuctionItemAtom[];
}

/** 주로 넣는 지역이나 품목을 모르면 null이다. 여러 품목을 함께 사는 공고에 주로 넣는 업체도 한 자리로 말할 수 없다. */
export function firmSeat(firm: Pick<FirmPeriodTotals, "mainArea" | "topItems" | "singleItemBidCount" | "severalItemBidCount"> | undefined): FirmSeat | null {
  if (firm === undefined || firm.mainArea === null) return null;
  const items = firmItems(firm);
  return items.kind === "known" ? { areaCodeValueId: firm.mainArea.codeValueId, items: items.items } : null;
}

export const sharesSeat = (left: FirmSeat, right: FirmSeat): boolean =>
  left.areaCodeValueId === right.areaCodeValueId && left.items.some((item) => right.items.includes(item));

export interface CallListEntry {
  readonly supplierPartyId: bigint;
  /** 전화에 쓸 번호를 골랐다. */
  readonly hasPhone: boolean;
}

/** 목록의 차례다. 번호부터 찾아야 하는 업체는 맨 끝에 모은다. 앞에서부터 이어 전화하는데 사이에 끼면 그때마다 멈춘다. */
export function callOrder(entries: readonly CallListEntry[], seatOf: (supplierPartyId: bigint) => FirmSeat | null): readonly bigint[] {
  const grouped = (hasPhone: boolean) =>
    groupedBySeat(entries.flatMap((entry) => (entry.hasPhone === hasPhone ? [entry.supplierPartyId] : [])), seatOf);
  return [...grouped(true), ...grouped(false)];
}

/** 저장한 차례를 지키되, 지역과 첫 품목이 같은 업체는 먼저 나온 업체 뒤에 모은다. 지역이나 품목을 모르는 업체는 혼자 선다. */
export function groupedBySeat(supplierPartyIds: readonly bigint[], seatOf: (supplierPartyId: bigint) => FirmSeat | null): readonly bigint[] {
  const groups = new Map<string, bigint[]>();
  for (const id of supplierPartyIds) {
    const seat = seatOf(id);
    const [first] = seat?.items ?? [];
    const key = seat === null || first === undefined ? `firm:${id}` : seatKey(seat.areaCodeValueId, first);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [id]);
    else group.push(id);
  }
  return [...groups.values()].flat();
}
