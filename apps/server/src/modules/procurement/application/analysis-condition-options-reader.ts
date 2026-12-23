/** @module 책임: 분석 조건 막대가 고를 수 있는 지역·기관·품목과 그 건수, 선택지별 축 건수(하한율·명단 크기·기초금액)를 읽는 port와 application record를 소유한다. */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { AnalysisCohortQuery, AnalysisRegionScheme } from "./analysis-time-series-reader";
import type { MartBuildLineage } from "./mart-build-lineage";
import type { BaseAmountRange } from "../shared/base-amount-near/application/base-amount-range";

/**
 * 조건 사전 조회다. 코호트 조건은 시간축과 **같은 것**을 쓰고 화면이 지금 펼친 자리(시도·기관 검색어)와 축별 건수 선택지를 더 받는다.
 *
 * `sido`는 그 시도 안의 시군구를 함께 세라는 뜻이고, `organizationQuery`는 기관 이름을 좁히는 말이다.
 * 기관 목록의 상한을 요청이 아니라 use case가 정하는 이유는 상한이 화면의 약속(더 적으라고 말하는
 * 자리)이지 호출자가 고를 값이 아니기 때문이다.
 */
export interface AnalysisConditionOptionsQuery extends AnalysisCohortQuery {
  readonly sido: bigint | null;
  readonly organizationQuery: string | null;
  readonly organizationLimit: number;
  /** 하한율·명단 크기·기초금액 선택지마다 건수를 함께 셀 때의 선택지다(#1245). null이면 세지 않는다. */
  readonly axisCounts: AnalysisAxisCountsRequest | null;
}

/** 축별 건수의 선택지다. 선택지는 use case가 정한다 — 화면의 약속(칩)이지 호출자가 고를 값이 아니다. */
export interface AnalysisAxisCountsRequest {
  readonly floorRatesMilli: readonly bigint[];
  /** 양끝 포함, `max`가 null이면 위로 끝이 없다. */
  readonly listCountBands: readonly { readonly min: number; readonly max: number | null }[];
  /** 기초금액 선택지(`0.5~2배`)의 범위다. 거름이 아니라 그 선택지의 건수를 셀 범위다. 기준이 없으면 null이고 그 선택지는 세지 않는다. */
  readonly nearRange: BaseAmountRange | null;
}

/** 축별 건수다. 각 축은 그 축 하나만 푼 집합에서 세고 다른 조건은 지금 그대로다. */
export interface AnalysisAxisCountsRecord {
  readonly floorRates: readonly { readonly floorRateMilli: bigint; readonly count: number }[];
  readonly listCount: {
    readonly all: number;
    readonly bands: readonly { readonly min: number; readonly max: number | null; readonly count: number }[];
  };
  readonly baseAmount: {
    readonly all: number;
    readonly near: { readonly range: BaseAmountRange; readonly count: number } | null;
  };
}

/** 지역 하나와 그 건수다. 라벨은 관측이라 없을 수 있고, 없다고 항목을 빼지 않는다(AGENTS 3). */
export interface AnalysisRegionCountRecord {
  readonly codeValueId: bigint;
  readonly code: string;
  readonly scheme: AnalysisRegionScheme;
  readonly label: string | null;
  readonly count: number;
}

/** 겹쳐 찍을 수 있는 기관 하나다. 같은 이름의 학교가 여럿이라 어느 지역인지를 함께 싣는다. */
export interface AnalysisOrganizationOptionRecord {
  readonly organizationId: bigint;
  readonly name: string | null;
  readonly region: Omit<AnalysisRegionCountRecord, "count"> | null;
  readonly count: number;
}

export interface AnalysisItemCountRecord {
  readonly atom: AuctionItemAtom;
  readonly count: number;
}

/** 지금 고른 비교 지역이다. 전국이면 없다. */
export interface AnalysisSelectedRegionRecord {
  readonly region: Omit<AnalysisRegionCountRecord, "count">;
  readonly parentSidoCodeValueId: bigint | null;
}

/**
 * 한 번의 조회가 돌려주는 것 전부다. 지역과 품목의 건수는 **그 축 하나만 푼 집합**에서 센다 —
 * "이것으로 바꾸면 몇 건이 되나"를 말하는 수라 다른 축까지 함께 풀면 그 약속이 깨진다(EAT-241).
 *
 * 활성 build가 없으면 계보가 null이고 모든 수가 0이다. 그것은 오류가 아니라 파생물이 아직 없는
 * 상태이며, 화면은 시간축 쪽에서 이미 같은 사실을 듣는다(ADR 0011).
 */
export interface AnalysisConditionOptionsReading {
  readonly selectedRegion: AnalysisSelectedRegionRecord | null;
  readonly sido: readonly AnalysisRegionCountRecord[];
  readonly sigungu: readonly AnalysisRegionCountRecord[];
  readonly regionUnobservedCount: number;
  readonly items: readonly AnalysisItemCountRecord[];
  readonly itemUnknownCount: number;
  readonly organizations: readonly AnalysisOrganizationOptionRecord[];
  readonly organizationsTruncated: boolean;
  /** 축별 건수를 묻지 않았으면 null이다. */
  readonly axisCounts: AnalysisAxisCountsRecord | null;
  readonly lineage: MartBuildLineage | null;
}

export interface AnalysisConditionOptionsReader {
  readConditionOptions(query: AnalysisConditionOptionsQuery): Promise<AnalysisConditionOptionsReading>;
}
