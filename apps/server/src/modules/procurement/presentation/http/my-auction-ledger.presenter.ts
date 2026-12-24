/** @module 책임: 계정 단위 장부·바뀐 줄 record를 공개 V1 응답으로 옮긴다. 줄 꼴은 사업장별 장부의 변환을 그대로 쓴다. */
import type { MyAuctionLedgerArrivalsV1Response, MyAuctionLedgerV1Response } from "@eatbid/contracts";

import { bigintText, collectedAfterBuildWire, instantText } from "../../../../platform/http/wire";
import type { AuctionLedgerRowRecord } from "../../application/auction-ledger-row";
import type { MyAuctionLedgerRecord } from "../../application/my-auction-ledger";
import type { MyAuctionLedgerArrivalsRecord } from "../../application/my-auction-ledger-arrivals";
import { replayBuildWire, rowWire } from "./auction-ledger.presenter";

/**
 * `winnerParty`가 참이면 줄의 낙찰 업체에 업체 id를 싣는다(`include=winner-party`, #1242). 묻지 않은 요청은 이름만이다 — 그 key를 모르는 옛
 * web이 strict parse에서 장부를 거부하지 않게 한다(기관 장부와 같은 규칙, #1119). `item`(줄의 품목, #1182)과 `collected`
 * (build 뒤에 바로 읽은 수집의 범위, ADR 0139)도 물은 요청에만 싣는다.
 */
export function toMyAuctionLedgerResponse(
  record: MyAuctionLedgerRecord,
  wire: { readonly winnerParty?: boolean; readonly item?: boolean; readonly collected?: boolean } = {},
): MyAuctionLedgerV1Response {
  const ledgerRowWire = (row: AuctionLedgerRowRecord) => ({
    ...rowWire(row, wire.winnerParty === true),
    ...(wire.item === true ? { itemLabel: row.itemLabel ?? null } : {}),
  });
  return {
    month: record.month,
    months: record.months.map(({ month, count }) => ({ month, count })),
    pass: { state: record.insidePass ? "inside-pass" : "outside-pass" },
    businesses: record.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), linked: business.linked })),
    summary: { ...record.summary },
    rows: record.rows.map((row) => ({ ...ledgerRowWire(row), result: row.result })),
    nextCursor: record.nextCursor === null ? null : `${record.nextCursor.auctionAttemptId}-${record.nextCursor.registeredBusinessId}`,
    // 묻지 않은 요청에는 key 자체를 싣지 않는다 — 옛 web의 strict parse가 모르는 key에서 깨진다(#1113).
    ...(record.beforeOpening === null ? {} : {
      beforeOpening: { total: record.beforeOpening.total, rows: record.beforeOpening.rows.map(ledgerRowWire) },
    }),
    ...(record.openingDay === "not-asked" ? {} : {
      openingDay: record.openingDay === null ? null : {
        day: record.openingDay.day,
        today: record.openingDay.today,
        total: record.openingDay.total,
        rows: record.openingDay.rows.map((row) => ({
          auctionId: bigintText(row.auctionAttemptId),
          businessId: bigintText(row.registeredBusinessId),
          openedAt: instantText(row.openedAt),
          state: row.state.kind === "opened" ? { kind: "opened", result: row.state.result } : { kind: "before-opening" },
        })),
      },
    }),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummary?.buildId ?? null),
      ...(wire.collected === true ? { collected: collectedAfterBuildWire(record.roundSummary) } : {}),
      learnedValueBuild: record.learnedValueBuild === null ? null : {
        buildId: bigintText(record.learnedValueBuild.buildId),
        computedAt: instantText(record.learnedValueBuild.computedAt),
      },
      ...replayBuildWire(record.replayBuild),
    },
  };
}

export function toMyAuctionLedgerArrivalsResponse(record: MyAuctionLedgerArrivalsRecord): MyAuctionLedgerArrivalsV1Response {
  if (record.kind === "reload") return { kind: "reload", asOf: instantText(record.asOf) };
  return {
    kind: "rows",
    ids: record.keys.map((key) => ({
      auctionId: bigintText(key.auctionAttemptId),
      businessId: bigintText(key.registeredBusinessId),
      arrivedAt: instantText(key.arrivedAt),
    })),
    throughBuildId: bigintText(record.throughBuildId),
    asOf: instantText(record.asOf),
  };
}
