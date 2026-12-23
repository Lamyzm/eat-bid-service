/**
 * @module 책임: 학교(구매기관) 상세의 공개 사실 use case 셋 — 머리·요약, 자주 넣는 업체, 지난 낙찰 점 — 이 같은 "지난 12달" 창과 같은 없는
 * 기관 판정을 쓰게 한다(06 §6.2, #933).
 */
import { organizationAuctionLedgerMonths } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { organizationId as toOrganizationId } from "../domain/organization-id";
import type { KstMonth } from "../domain/kst-month";
import type { AnalysisItemFilter } from "./analysis-time-series-reader";
import { readAwardPoints, type AreaAwardPointsRecord, type AwardPointsConditionInput } from "./award-points";
import type { AwardPointsReader } from "./award-points-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { ledgerOpenedRange, organizationLedgerWindow } from "./get-auction-ledger";
import type { OrganizationBiddersRead, OrganizationDetailReader, OrganizationProfileRead } from "./organization-detail-reader";
import { OrganizationNotFound } from "./organization-not-found";

/** 한 응답의 업체 상한이다. 공개 계약 `maxOrganizationBidders`와 같다. */
export const ORGANIZATION_BIDDERS_LIMIT = 1_000;

export interface OrganizationWindowRecord {
  readonly asOf: Temporal.Instant;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
}

export type OrganizationProfileRecord = OrganizationProfileRead & OrganizationWindowRecord;
export type OrganizationBiddersRecord = OrganizationBiddersRead & OrganizationWindowRecord & {
  /** 거른 품목이다. 거르지 않았으면 전체(`all`)다. presenter가 거른 요청에만 되돌려 싣는다. */
  readonly itemFilter: AnalysisItemFilter;
};

/** 자주 넣는 업체의 opt-in이다(#1245). 보내지 않으면 지난 12달·품목 전체·하한 나눔 없음이다. */
export interface OrganizationBiddersOptions {
  readonly months: 12 | 24;
  readonly itemFilter: AnalysisItemFilter;
  readonly floorSplit: boolean;
}

/** 자주 넣는 업체의 기본 기간(달)이다. 기관 장부·학교 머리와 같은 "지난 12달"이다. */
export const BIDDERS_DEFAULT_MONTHS = organizationAuctionLedgerMonths;

const DEFAULT_BIDDERS_OPTIONS: OrganizationBiddersOptions = { months: BIDDERS_DEFAULT_MONTHS, itemFilter: { kind: "all" }, floorSplit: false };

function attempt<Value>(read: () => Promise<Value>): Effect.Effect<Value, OrganizationNotFound | ProcurementDependencyUnavailable> {
  return Effect.tryPromise({
    try: read,
    catch: (cause) => cause instanceof OrganizationNotFound ? cause : new ProcurementDependencyUnavailable(cause),
  });
}

function found<Value>(organizationId: bigint, value: Value | null): Value {
  if (value === null) throw new OrganizationNotFound(toOrganizationId(organizationId));
  return value;
}

/**
 * 머리·요약과 자주 넣는 업체다. 요청당 시각을 한 번 읽어 창을 정한다(AGENTS 17) — 기관 장부와 같은 식이라 같은 화면의 지난 공고 표와 공고 수가
 * 맞는다. 공개 사실이라 계정을 묻지 않고, 고객 배정은 읽지도 싣지도 않는다(PDR-0032 결정 7).
 */
export class GetOrganizationDetail {
  constructor(private readonly reader: OrganizationDetailReader, private readonly clock: Clock) {}

  profile(organizationId: bigint): Effect.Effect<OrganizationProfileRecord, OrganizationNotFound | ProcurementDependencyUnavailable> {
    return attempt(async () => {
      const { asOf, window, range } = this.window();
      const read = found(organizationId, await this.reader.readProfile({ organizationId, range }));
      return { ...read, asOf, window };
    });
  }

  bidders(
    organizationId: bigint,
    options: OrganizationBiddersOptions = DEFAULT_BIDDERS_OPTIONS,
  ): Effect.Effect<OrganizationBiddersRecord, OrganizationNotFound | ProcurementDependencyUnavailable> {
    return attempt(async () => {
      const { asOf, window, range } = this.window(options.months);
      const read = found(organizationId, await this.reader.readBidders({
        organizationId,
        range,
        limit: ORGANIZATION_BIDDERS_LIMIT,
        itemFilter: options.itemFilter,
        floorSplit: options.floorSplit,
      }));
      return { ...read, asOf, window, itemFilter: options.itemFilter };
    });
  }

  private window(months: number = organizationAuctionLedgerMonths) {
    const asOf = this.clock.now();
    const window = organizationLedgerWindow(months, asOf);
    return { asOf, window, range: ledgerOpenedRange(window, asOf) };
  }
}

/**
 * 학교 상세 지난 공고 판의 점과 조건 칸 건수다. 공고 상세의 지역 점과 같은 규칙(`readAwardPoints`)을 기관 범위에 쓴다 — 기간은 지역 점과 같은
 * mart build 기준 날짜 경계다.
 */
export class ListOrganizationAwardPoints {
  constructor(private readonly reader: AwardPointsReader) {}

  execute(input: AwardPointsConditionInput & { readonly organizationId: bigint }): Effect.Effect<
    AreaAwardPointsRecord,
    OrganizationNotFound | ProcurementDependencyUnavailable
  > {
    return attempt(async () => found(
      input.organizationId,
      await readAwardPoints(this.reader, { kind: "organization", organizationId: input.organizationId }, input),
    ));
  }
}
