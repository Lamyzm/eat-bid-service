/**
 * @module 책임: 분석 조건 막대의 판 셋(지역·품목·기관)이 고를 것과 그 건수를 읽는 port와 application record를 소유한다. 판마다
 * 따로 읽어 한 판을 열 때 다른 판의 건수를 세지 않는다(#1011).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { AnalysisCohortQuery, AnalysisRegionScheme } from "../../application/analysis-time-series-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

/** 지역 선택지 조회다. `sido`는 그 시도 안의 시군구를 함께 세라는 뜻이며, null이면 시군구를 세지 않는다. */
export interface AnalysisRegionOptionsQuery extends AnalysisCohortQuery {
  readonly sido: bigint | null;
}

/**
 * 기관 선택지 조회다. 목록 상한을 요청이 아니라 use case가 정하는 이유는 상한이 화면의 약속(더 적으라고 말하는 자리)이지
 * 호출자가 고를 값이 아니기 때문이다.
 */
export interface AnalysisOrganizationOptionsQuery extends AnalysisCohortQuery {
  readonly organizationQuery: string | null;
  readonly organizationLimit: number;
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
 * 지역과 품목의 건수는 **그 축 하나만 푼 집합**에서 센다 — "이것으로 바꾸면 몇 건이 되나"를 말하는 수라 다른 축까지 함께 풀면
 * 그 약속이 깨진다(EAT-241). 활성 build가 없으면 계보가 null이고 모든 수가 0이다. 그것은 오류가 아니라 파생물이 아직 없는
 * 상태다(ADR 0011).
 */
export interface AnalysisRegionOptionsReading {
  readonly selectedRegion: AnalysisSelectedRegionRecord | null;
  readonly sido: readonly AnalysisRegionCountRecord[];
  readonly sigungu: readonly AnalysisRegionCountRecord[];
  readonly regionUnobservedCount: number;
  readonly lineage: MartBuildLineage | null;
}

/**
 * `totalCount`는 품목 축을 푼 집합의 회차 수다. 원자별 건수와 **같은 문장**에서 세므로 두 수가 다른 build나 시점을 말하지
 * 않는다 — 따로 세면 그 사이에 build가 바뀌어 `전체 품목`이 원자별 건수보다 작아 보일 수 있다.
 */
export interface AnalysisItemOptionsReading {
  readonly items: readonly AnalysisItemCountRecord[];
  readonly unknownCount: number;
  readonly totalCount: number;
  readonly lineage: MartBuildLineage | null;
}

export interface AnalysisOrganizationOptionsReading {
  readonly organizations: readonly AnalysisOrganizationOptionRecord[];
  readonly truncated: boolean;
  readonly lineage: MartBuildLineage | null;
}

export interface AnalysisOptionReader {
  readRegionOptions(query: AnalysisRegionOptionsQuery): Promise<AnalysisRegionOptionsReading>;
  readItemOptions(query: AnalysisCohortQuery): Promise<AnalysisItemOptionsReading>;
  readOrganizationOptions(query: AnalysisOrganizationOptionsQuery): Promise<AnalysisOrganizationOptionsReading>;
}
