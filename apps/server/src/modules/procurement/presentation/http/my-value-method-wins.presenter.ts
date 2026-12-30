/** @module 책임: 값 방식 집계 record를 공개 V1 응답으로 옮긴다. 숫자·구간·목록 순서는 use case가 정한 그대로 싣고 다시 셈하지 않는다. */
import { moneyCodec, type MyValueMethodWinsV1Response, type ValueMethodFiguresWire } from "@eatbid/contracts";
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";
import { z } from "zod";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyValueMethodWinsRecord } from "../../application/get-my-value-method-wins";
import type { ResultReplayComparison } from "../../application/replay-comparison";
import { valueWire } from "./auction-ledger.presenter";

const ZERO_WON = krw(canonicalDecimal("0.00", 2));

const moneyWire = (money: Money) => z.encode(moneyCodec, money);

/** 견준 공고가 없는 달·방식은 0건·0원이다 — 화면은 `compared` 0으로 막대를 그리지 않는다. */
function figuresWire(comparison: ResultReplayComparison | null): ValueMethodFiguresWire {
  const value = comparison ?? {
    compared: 0, won: 0, wonAmount: ZERO_WON, replayWon: 0, replayAmount: ZERO_WON, missed: 0, replayWonMissed: 0, replayAmountMissed: ZERO_WON,
  };
  return {
    compared: value.compared,
    won: value.won,
    wonAmount: moneyWire(value.wonAmount),
    replayWon: value.replayWon,
    replayAmount: moneyWire(value.replayAmount),
    missed: value.missed,
    replayWonMissed: value.replayWonMissed,
    replayAmountMissed: moneyWire(value.replayAmountMissed),
  };
}

/** `title`이 참이면 놓친 공고 줄에 공고 제목을 싣는다(`include=title`, #1182). 묻지 않은 요청에 실으면 옛 web이 strict 검증에서 응답을 거부한다. */
export function toMyValueMethodWinsResponse(
  record: MyValueMethodWinsRecord,
  wire: { readonly title?: boolean } = {},
): MyValueMethodWinsV1Response {
  const { missed } = record;
  return {
    fromMonth: record.span.fromMonth,
    throughMonth: record.span.throughMonth,
    methods: record.methods.map(({ method, comparison, months, years }) => ({
      method,
      figures: figuresWire(comparison),
      months: months.map((month) => ({ month: month.month, figures: figuresWire(month.comparison) })),
      ...(years === undefined ? {} : {
        years: years.map((year) => ({ fromMonth: year.fromMonth, throughMonth: year.throughMonth, figures: figuresWire(year.comparison) })),
      }),
    })),
    // 고르지 않은 칸은 key를 싣지 않는다.
    ...(record.businesses === null ? {} : {
      businesses: record.businesses.map((business) => ({
        businessId: bigintText(business.registeredBusinessId),
        linked: business.linked,
        methods: business.methods.map(({ method, compared, replayWon }) => ({ method, compared, replayWon })),
      })),
    }),
    ...(record.selectedSource === null ? {} : {
      selectedSource: { method: record.selectedSource.method, months: record.selectedSource.months.map(({ month, method }) => ({ month, method })) },
    }),
    // 방식을 고르지 않은 요청에는 key를 싣지 않는다.
    ...(missed === null ? {} : {
      missed: {
        method: missed.method,
        total: missed.total,
        rows: missed.rows.map((row) => ({
          auctionId: bigintText(row.auctionAttemptId),
          openedAt: instantText(row.openedAt),
          organization: { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
          itemLabel: row.itemLabel,
          ...(wire.title === true ? { title: row.title } : {}),
          bidderCount: row.bidderCount,
          baseAmount: moneyWire(row.baseAmount),
          floor: valueWire(row.floor),
          methodValue: valueWire(row.methodValue),
          winning: valueWire(row.winning),
          winner: row.winner === null ? null : { supplierPartyId: bigintText(row.winner.supplierPartyId), name: row.winner.label },
          mine: row.mine.map((own) => ({ businessId: bigintText(own.registeredBusinessId), value: valueWire(own.value), result: own.result })),
        })),
        nextCursor: missed.nextCursor === null ? null : bigintText(missed.nextCursor),
      },
    }),
    basis: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
  };
}
