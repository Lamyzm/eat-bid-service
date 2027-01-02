/**
 * @module 책임: 홈 전국 현황판이 읽는 오늘 소식 record(공고지역별 건수, 받은 시각으로 묶은 새 공고·결과 줄)와, 두 갈래의 활성 build를 한 스냅샷에 고정해
 * 그것을 읽는 port를 정의한다(#1182).
 *
 * 오늘 줄이 무엇인지는 오늘 수집(`intake-today-reader.ts`)과 같다. 지도 건수, 볼 소식 단추, 목록 묶음이 모두 이 port 하나의 줄을 센다.
 */
import type { Temporal } from "@eatbid/domain";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { MartBuildLineage } from "../../../procurement/application/mart-build-lineage";
import type {
  IntakeNoticeFacts,
  IntakeResultFacts,
  IntakeTodayCodeRecord,
  IntakeTodayKind,
  IntakeTodayWindow,
} from "../../application/intake-today-reader";

/** 갈래마다 고정한 활성 build다. 없으면 null이고 그 갈래의 줄은 없다. */
export type NationalBuilds = Readonly<Record<IntakeTodayKind, MartBuildLineage | null>>;

/** 한 지역의 건수다. 네 수가 세는 대상은 공개 계약 `intakeRegionCountsSchema`가 정한다. */
export interface RegionCounts {
  readonly notices: number;
  readonly results: number;
  readonly openings: number;
  readonly opened: number;
}

/** 공고지역 (시도, 시군구) 한 쌍의 건수다. 번역하지 못한 지역은 null 그대로 온다. */
export interface RegionCountRecord {
  readonly sidoId: bigint | null;
  readonly sigunguId: bigint | null;
  readonly counts: RegionCounts;
}

/** 공고지역 코드 사전이다. `active`가 false면 eaT가 그만 쓴다고 말한 코드다. */
export interface RegionCodeRecord extends IntakeTodayCodeRecord {
  readonly active: boolean;
}

export interface SidoCodeRecord extends RegionCodeRecord {
  readonly shapeKeys: readonly string[];
  /** 원천이 말한 부모 관계(`code_mapping`의 `parent`)로 이 시도에 속한 시군구다. 순서는 코드값 id다. */
  readonly sigungus: readonly RegionCodeRecord[];
}

/** 목록에 거는 거름이다. 시군구는 그 가운데 하나에 속하면 걸린다. null이면 거르지 않는다. */
export interface FeedFilter {
  readonly kind: IntakeTodayKind | null;
  readonly sidoId: bigint | null;
  /** `sidoId`에 건수가 더해진 통합 전 시도다(`folded-sidos.ts`). 거름은 둘 가운데 어느 시도든 통과시킨다. */
  readonly foldedSidoIds?: readonly bigint[];
  readonly sigunguIds: readonly bigint[] | null;
}

/** 함께 들어온 한 갈래의 줄이다. `count`는 거름을 통과한 묶음 전체의 줄 수이고 `rows`는 그 일부다. */
export type FeedGroupRecord =
  | { readonly kind: "notices"; readonly arrivedAt: Temporal.Instant; readonly count: number; readonly rows: readonly IntakeNoticeFacts[] }
  | { readonly kind: "results"; readonly arrivedAt: Temporal.Instant; readonly count: number; readonly rows: readonly IntakeResultFacts[] };

export interface FeedRecord {
  /** 쪽과 상관없이 거름을 통과한 그 날 줄 수다. */
  readonly total: number;
  /** 늦은 묶음부터, 같은 시각이면 새 공고·결과 차례다. */
  readonly groups: readonly FeedGroupRecord[];
  /** 이 쪽보다 이른 묶음이 더 있다. */
  readonly hasMore: boolean;
}

/** 받은 시각 `instants`개를 한 쪽으로 읽는다. 같은 시각의 두 갈래 묶음은 나뉘지 않는다. */
export interface FeedPagePick {
  readonly before: Temporal.Instant | null;
  readonly instants: number;
  readonly rowsPerGroup: number;
}

/** 묶음 하나를 앞에서 보인 줄 다음부터 읽는다. */
export interface FeedGroupPick {
  readonly kind: IntakeTodayKind;
  readonly arrivedAt: Temporal.Instant;
  readonly after: bigint | null;
  readonly rows: number;
}

export interface NationalBoardSnapshot {
  readonly builds: NationalBuilds;
  /** 결과와 개찰 줄이 어느 build와 그 뒤 어느 수집까지 담았는지다. 활성 build가 없으면 null이다. */
  readonly roundSummary: RoundSummaryBasis | null;
  regionCodes(asOf: Temporal.Instant): Promise<readonly SidoCodeRecord[]>;
  regionCounts(window: IntakeTodayWindow): Promise<readonly RegionCountRecord[]>;
  /** `[from, until)`에서 취소되지 않은 개찰이 있는 첫 KST 날의 0시와 그날 공고 수다. 없으면 null이다. */
  nextOpening(from: Temporal.Instant, until: Temporal.Instant): Promise<{ readonly dayStart: Temporal.Instant; readonly openings: number } | null>;
  /** `[from, until)`에 새 공고나 결과가 가장 늦게 들어온 시각이다. 거르지 않은 전국 두 갈래로 본다. 없으면 null이다. */
  latestArrival(from: Temporal.Instant, until: Temporal.Instant): Promise<Temporal.Instant | null>;
  feedPage(window: IntakeTodayWindow, filter: FeedFilter, pick: FeedPagePick): Promise<FeedRecord>;
  /** 묶음이 사라졌으면 `groups`가 빈다. */
  feedGroup(window: IntakeTodayWindow, filter: FeedFilter, pick: FeedGroupPick): Promise<FeedRecord>;
}

export interface NationalBoardReader {
  /** 한 요청의 모든 읽기를 한 스냅샷에서 한다. 문장 사이에 build가 바뀌면 단추의 수와 지도의 수가 다른 순간을 말한다. */
  inSnapshot<Value>(read: (snapshot: NationalBoardSnapshot) => Promise<Value>): Promise<Value>;
}
