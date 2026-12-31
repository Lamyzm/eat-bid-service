/** @module 책임: 결과 기간 집계 record를 공개 V1 응답으로 옮긴다. 숫자는 셈 그대로 싣고 다시 계산하지 않는다. */
import { moneyCodec, type MyResultFiguresWire, type MyResultNearMissWire, type MyResultPeriodsV1Response, type MyResultPointsWire } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { MyResultNearMisses, MyResultPeriodsRecord, NearMissClosest } from "../../application/get-my-result-periods";
import type { PointMethodValue, ResultPointRecord } from "../../application/result-period-extras";
import type { ResultFigures, ResultPeriods } from "../../application/result-period-tally";

/** 낙찰 금액은 물은 셈에만 있다 — 묻지 않은 요청의 figures에는 key가 없다. */
export function figuresWire(figures: ResultFigures): MyResultFiguresWire {
  const { wonAmount, ...counts } = figures;
  return { ...counts, replay: { ...figures.replay }, ...(wonAmount === undefined ? {} : { wonAmount: z.encode(moneyCodec, wonAmount) }) };
}

function nearMissWire(record: { readonly within: number; readonly closest: NearMissClosest | null }): MyResultNearMissWire {
  const { closest } = record;
  return {
    within: record.within,
    closest: closest === null ? null : {
      auctionId: bigintText(closest.auctionAttemptId),
      openedAt: instantText(closest.openedAt),
      organization: { organizationId: bigintText(closest.organization.organizationId), label: closest.organization.label },
      gap: { value: closest.gap, unit: "percentage-points" },
    },
  };
}

function nearMissesWire(nearMiss: MyResultNearMisses): NonNullable<MyResultPeriodsV1Response["nearMiss"]> {
  return {
    months: nearMiss.months.map((month) => ({ month: month.month, ...nearMissWire(month) })),
    years: nearMiss.years.map((year) => ({ fromMonth: year.fromMonth, throughMonth: year.throughMonth, ...nearMissWire(year) })),
    total: { fromMonth: nearMiss.total.fromMonth, throughMonth: nearMiss.total.throughMonth, ...nearMissWire(nearMiss.total) },
  };
}

function methodValueWire(value: PointMethodValue) {
  return value === null ? null : { rate: baseRelativeBidRateWire(value.rate), won: value.won, belowFloor: value.belowFloor };
}

function pointsWire(points: { readonly total: number; readonly rows: readonly ResultPointRecord[] }): MyResultPointsWire {
  return {
    total: points.total,
    rows: points.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      openedAt: instantText(row.openedAt),
      result: row.result,
      floor: baseRelativeBidRateWire(row.floor),
      winning: baseRelativeBidRateWire(row.winning),
      own: baseRelativeBidRateWire(row.own),
      near: row.near,
      mine: row.mine.map((own) => ({
        businessId: bigintText(own.registeredBusinessId),
        rate: baseRelativeBidRateWire(own.rate),
        result: own.result,
        ...(own.methods === undefined ? {} : {
          methods: {
            selected: methodValueWire(own.methods.selected),
            k2: methodValueWire(own.methods.k2),
            b0: methodValueWire(own.methods.b0),
            v6: methodValueWire(own.methods.v6),
          },
        }),
      })),
    })),
  };
}

function periodsWire(periods: ResultPeriods): Pick<MyResultPeriodsV1Response, "months" | "years" | "total"> {
  return {
    months: periods.months.map(({ month, figures }) => ({ month, figures: figuresWire(figures) })),
    years: periods.years.map(({ fromMonth, throughMonth, figures }) => ({ fromMonth, throughMonth, figures: figuresWire(figures) })),
    total: { fromMonth: periods.total.fromMonth, throughMonth: periods.total.throughMonth, figures: figuresWire(periods.total.figures) },
  };
}

export function toMyResultPeriodsResponse(record: MyResultPeriodsRecord): MyResultPeriodsV1Response {
  return {
    fromMonth: record.span.fromMonth,
    throughMonth: record.span.throughMonth,
    ...periodsWire(record),
    // 달을 고르지 않은 요청이면 key를 싣지 않는다 — 옛 화면이 받던 응답과 같다.
    ...(record.daysOfMonth === null
      ? {}
      : { daysOfMonth: { month: record.daysOfMonth.month, days: record.daysOfMonth.days.map(({ day, figures }) => ({ day, figures: figuresWire(figures) })) } }),
    reports: record.reports.map(({ month, report }) => ({ month, report: { kind: report } })),
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      ...periodsWire(business),
    })),
    // 고르지 않은 칸은 key를 싣지 않는다 — 옛 화면이 받던 응답과 같다.
    ...(record.nearMiss === null ? {} : { nearMiss: nearMissesWire(record.nearMiss) }),
    ...(record.points === null ? {} : { points: pointsWire(record.points) }),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
  };
}
