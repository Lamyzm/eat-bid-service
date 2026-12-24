/** @module 책임: 결과 공고 목록 record를 공개 V1 응답으로 옮긴다. 순서·건수·대표 값은 use case가 정한 그대로 싣고 다시 셈하지 않는다. */
import { moneyCodec, type MyResultAuctionsV1Response, type ResultAuctionMethodsWire } from "@eatbid/contracts";
import { z } from "zod";

import { bidRateWire, bigintText, instantText } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { MyResultAuctionsRecord } from "../../application/list-my-result-auctions";
import type { ResultAuctionMethods, ResultAuctionMethodValue } from "../../application/result-auction-row";

function methodValueWire(value: ResultAuctionMethodValue): ResultAuctionMethodsWire["selected"] {
  return value === null ? null : { value: valueWire(value.value), won: value.won, belowFloor: value.belowFloor };
}

function methodsWire(methods: ResultAuctionMethods): ResultAuctionMethodsWire {
  return {
    selected: methodValueWire(methods.selected),
    k2: methodValueWire(methods.k2),
    b0: methodValueWire(methods.b0),
    v6: methodValueWire(methods.v6),
  };
}

/** @param withTitle 요청이 `include=title`로 공고 제목을 물었는가다. 묻지 않은 응답에는 key를 싣지 않는다. */
export function toMyResultAuctionsResponse(record: MyResultAuctionsRecord, { withTitle }: { readonly withTitle: boolean }): MyResultAuctionsV1Response {
  return {
    fromMonth: record.span.fromMonth,
    throughMonth: record.span.throughMonth,
    // 건수를 묻지 않은 요청에는 key를 싣지 않는다.
    ...(record.counts === null ? {} : {
      counts: { ...record.counts.results },
      compare: record.counts.compare.map(({ method, compared, replayOnly, mineOnly, both }) => ({ method, compared, replayOnly, mineOnly, both })),
    }),
    rows: record.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      openedAt: instantText(row.openedAt),
      organization: { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
      itemLabel: row.itemLabel,
      ...(withTitle ? { title: row.title } : {}),
      bidderCount: row.bidderCount,
      baseAmount: z.encode(moneyCodec, row.baseAmount),
      floorRate: bidRateWire(row.floorRate),
      floor: valueWire(row.floor),
      winning: valueWire(row.winning),
      winner: row.winner === null ? null : { supplierPartyId: bigintText(row.winner.supplierPartyId), name: row.winner.label },
      result: row.result,
      own: valueWire(row.own),
      methods: methodsWire(row.methods),
      mine: row.mine.map((own) => ({
        businessId: bigintText(own.registeredBusinessId),
        value: valueWire(own.value),
        result: own.result,
        methods: methodsWire(own.methods),
      })),
    })),
    days: record.days.map(({ day, auctions, won }) => ({ day, auctions, won })),
    nextCursor: record.nextCursor === null ? null : bigintText(record.nextCursor),
    basis: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
  };
}
