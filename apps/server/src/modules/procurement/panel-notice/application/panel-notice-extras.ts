/**
 * @module 책임: 패널 공고 기록에 물은 요청에만 덧붙이는 사실 — 이 공고에 넣은 계정의 사업장, 이 사업장의 최근 1년 낙찰 — 을 이미 있는 조회에서 모은다
 * (#1556). 새로 세지 않는다. 여기서 따로 세면 같은 숫자가 결과 화면과 패널에서 다르게 보인다.
 */
import { panelRecentYearMonths } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { NO_RESULT_PERIODS_INCLUDES, type GetMyResultPeriods, type MyResultPeriodsFailure, type MyResultPeriodsRecord } from "../../application/get-my-result-periods";
import { selectMyLedgerBusinesses } from "../../application/my-auction-ledger";
import { kstMonthOf, shiftKstMonth } from "../../domain/kst-month";

/** 덧붙일 칸이다. 공개 계약 `MY_PANEL_NOTICE_INCLUDES`와 같다. */
export interface PanelNoticeIncludes {
  readonly withoutPass: boolean;
  readonly myBusinesses: boolean;
  readonly recentYear: boolean;
  /** `recentYear`를 물었을 때만 뜻이 있다. */
  readonly recentYearComparedWon?: boolean;
  readonly itemLabel: boolean;
}

export const NO_PANEL_NOTICE_INCLUDES: PanelNoticeIncludes = {
  withoutPass: false, myBusinesses: false, recentYear: false, itemLabel: false,
};

export interface PanelNoticeExtraPorts {
  readonly snapshot: UnitOfWork;
  readonly businesses: RegisteredBusinessReader;
  /** 확장이 넣은 금액을 본 사업장만 map에 있다. 공고 상세의 개찰 전 칸과 같은 읽기다. */
  readonly entered: {
    submittedAmounts(input: {
      readonly registeredBusinessIds: readonly bigint[];
      readonly auctionAttemptId: bigint;
    }): Promise<ReadonlyMap<bigint, unknown>>;
  };
  readonly periods: Pick<GetMyResultPeriods, "execute">;
  readonly clock: Clock;
}

export interface MyBusinessesOnNotice {
  /** 등록 순서다. 여기 없는 사업장은 넣었는지 모르는 곳이다(AGENTS 3). */
  readonly enteredBusinessIds: readonly bigint[];
  /** 원본 업체로 이어진 사업장이다. 한 업체에 사업장이 둘이면 먼저 등록한 곳이다. */
  readonly businessByParty: ReadonlyMap<bigint, bigint>;
}

export interface PanelRecentYear {
  readonly asOf: Temporal.Instant;
  readonly linked: boolean;
  readonly total: MyResultPeriodsRecord["total"];
  readonly months: MyResultPeriodsRecord["months"];
  /** 묻지 않았으면 null이다. */
  readonly comparedWon: MyResultPeriodsRecord["comparedWon"];
  readonly calculationVersion: string;
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuildId: bigint | null;
}

export async function myBusinessesOnNotice(
  ports: PanelNoticeExtraPorts,
  input: { readonly workspaceId: bigint; readonly auctionAttemptId: bigint },
): Promise<MyBusinessesOnNotice> {
  const mine = await ports.snapshot.run((handle) => selectMyLedgerBusinesses(ports.businesses, handle, input.workspaceId, null));
  const registeredBusinessIds = mine.map((business) => business.registeredBusinessId);
  const amounts = await ports.entered.submittedAmounts({ registeredBusinessIds, auctionAttemptId: input.auctionAttemptId });
  const businessByParty = new Map<bigint, bigint>();
  for (const { registeredBusinessId, supplierPartyId } of mine) {
    if (supplierPartyId !== null && !businessByParty.has(supplierPartyId)) businessByParty.set(supplierPartyId, registeredBusinessId);
  }
  return { enteredBusinessIds: registeredBusinessIds.filter((id) => amounts.has(id)), businessByParty };
}

/** 두 끝을 모두 적는다. 끝을 비우면 달이 바뀌는 순간에 두 시계가 다른 달을 읽어 열세 달이 될 수 있다. */
export function recentYearOf(
  ports: PanelNoticeExtraPorts,
  input: { readonly workspaceId: bigint; readonly registeredBusinessId: bigint; readonly comparedWon: boolean },
): Effect.Effect<PanelRecentYear, MyResultPeriodsFailure> {
  const throughMonth = kstMonthOf(ports.clock.now());
  return ports.periods.execute({
    workspaceId: input.workspaceId,
    businessIds: [input.registeredBusinessId],
    range: { fromMonth: shiftKstMonth(throughMonth, 1 - panelRecentYearMonths), throughMonth },
    include: { ...NO_RESULT_PERIODS_INCLUDES, comparedWon: input.comparedWon },
  }).pipe(Effect.map((periods) => ({
    asOf: periods.asOf,
    linked: periods.businesses.some((business) => business.linked),
    total: periods.total,
    months: periods.months,
    comparedWon: input.comparedWon ? periods.comparedWon : null,
    calculationVersion: periods.calculationVersion,
    roundSummaryBuildId: periods.roundSummaryBuildId,
    replayBuildId: periods.replayBuild?.buildId ?? null,
  })));
}
