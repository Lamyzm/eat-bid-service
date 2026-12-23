/** @module 책임: 결과 기간 집계 record를 공개 V1 응답으로 옮긴다. 숫자는 셈 그대로 싣고 다시 계산하지 않는다. */
import type { MyResultFiguresWire, MyResultPeriodsV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyResultPeriodsRecord } from "../../application/get-my-result-periods";
import type { ResultFigures, ResultPeriods } from "../../application/result-period-tally";

function figuresWire(figures: ResultFigures): MyResultFiguresWire {
  return { ...figures, replay: { ...figures.replay } };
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
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
  };
}
