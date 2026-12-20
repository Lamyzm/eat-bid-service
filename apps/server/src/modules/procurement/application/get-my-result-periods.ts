/**
 * @module 책임: 결과 화면 기간 집계 — 요청 계정의 고른 사업장들이 2017년 12월부터 이번 달까지 넣은 공고의 달마다·해마다·전체 기간 숫자와
 * 사업장마다의 같은 숫자, 달마다 확정 리포트 발행 여부, 근거 — 를 모으는 use case를 소유한다(PDR-0035 결정 6, #1174).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import { kstMonth, kstMonthsBetween, type KstMonth } from "../domain/kst-month";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { spanThrough, type MyResultTallyReader } from "./my-result-tallies";
import { resultPeriodsOf, type ResultPeriods, type ResultSpan } from "./result-period-tally";

/**
 * 결과 기록이 시작하는 달이다. 우리가 가진 eaT 개찰 결과가 2017년 12월부터다(PDR-0035 결정 6). 공개 계약 `resultPeriodsFirstMonth`와 같다.
 */
export const RESULT_PERIODS_FIRST_MONTH: KstMonth = kstMonth("2017-12");

/**
 * 기간 셈의 판이다. 줄과 결과 말은 장부 규칙(`AUCTION_LEDGER_CALCULATION_VERSION`)을 따르므로 둘을 함께 적는다 — 장부 규칙이 바뀌면 같은
 * 기간 셈 판이라도 숫자가 바뀐다. 달·해로 묶는 규칙이나 다시 계산한 값을 세는 규칙을 바꾸면 앞 판을 올린다(AGENTS 7).
 */
export const RESULT_PERIODS_CALCULATION_VERSION = `periods-1+${AUCTION_LEDGER_CALCULATION_VERSION}`;

export type MyResultMonthReport = "issued" | "not-issued";

export interface MyResultPeriodsRecord extends ResultPeriods {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly span: ResultSpan;
  readonly reports: readonly { readonly month: KstMonth; readonly report: MyResultMonthReport }[];
  readonly businesses: readonly (ResultPeriods & { readonly registeredBusinessId: bigint; readonly linked: boolean })[];
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

export type MyResultPeriodsFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

export class GetMyResultPeriods {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Effect.Effect<MyResultPeriodsRecord, MyResultPeriodsFailure> {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.businessIds),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(workspaceId: bigint, businessIds: readonly bigint[] | null): Promise<MyResultPeriodsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    const read = await this.tallies.read(this.snapshot, { workspaceId, businessIds, span, asOf });
    return {
      asOf,
      calculationVersion: RESULT_PERIODS_CALCULATION_VERSION,
      span,
      ...resultPeriodsOf(read.tallies, span),
      // 확정 리포트 보관(`app.report_*`, #743)이 아직 없어 발행된 달이 없다. 보관이 생기면 그 port로 이 자리를 채운다.
      reports: kstMonthsBetween(span.fromMonth, span.throughMonth).map((month) => ({ month, report: "not-issued" as const })),
      businesses: read.selected.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        linked: business.supplierPartyId !== null,
        ...resultPeriodsOf(read.tallies, span, [business.registeredBusinessId]),
      })),
      roundSummaryBuildId: read.roundSummaryBuildId,
      replayBuild: read.replayBuild,
    };
  }
}
