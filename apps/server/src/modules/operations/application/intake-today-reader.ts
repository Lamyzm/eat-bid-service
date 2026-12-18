/**
 * @module 책임: 오늘 수집이 읽는 회차 띠·시도별 건수·회차에 붙은 줄 record와, 활성 build 하나를 고정해 그것을 읽는 port를 정의한다(05 §5.5).
 *
 * 회차에 줄을 붙이는 규칙은 adapter SQL이 한 곳에서 소유한다 — 줄의 받은 시각(build 활성화) 직전에 끝난 이 갈래의 발행 회차다. 발행 연결
 * (`mart.build.publication_id → ingest.publication.run_id`)이 더 직접적이지만 API 역할이 `ingest.publication`을 읽지 못하고, 권한을 열면
 * 배포 중 옛 서버 readiness가 떨어진다. 2026-12-16 운영 30일 실측에서 열린 공고 build 1,222개 중 1,217개가 두 규칙에서 같은 회차였다.
 */
import type { BaseRelativeBidRate, BidRate, Money, Temporal } from "@eatbid/domain";

import type { MartBuildLineage } from "../../procurement/application/mart-build-lineage";

export type IntakeTodayKind = "notices" | "results";

export interface IntakeTodayCodeRecord {
  readonly codeValueId: bigint;
  readonly code: string;
  readonly scheme: string;
  readonly label: string | null;
}

export interface IntakeTodayRunRecord {
  /** 회차(workflow 하나)에서 가장 늦게 끝난 run의 id다. */
  readonly runId: string;
  readonly reconcile: boolean;
  readonly startedAt: Temporal.Instant;
  readonly endedAt: Temporal.Instant;
  /** 이 회차에 붙은 그 날 줄 수다(시도 거름 없음). */
  readonly count: number;
}

export interface IntakeTodaySidoRecord {
  readonly sido: IntakeTodayCodeRecord;
  readonly shapeKeys: readonly string[];
  readonly count: number;
}

export interface IntakeTodayOverviewRecord {
  readonly runs: readonly IntakeTodayRunRecord[];
  readonly sidos: readonly IntakeTodaySidoRecord[];
  readonly unknownRegionCount: number;
  readonly sampleCount: number;
}

interface IntakeTodayRowBase {
  readonly auctionAttemptId: bigint;
  readonly runId: string | null;
  /** 같은 회차·같은 시도 거름 안의 줄 수다. 화면의 `이 회차 N건`이다. */
  readonly runRowCount: number;
  readonly arrivedAt: Temporal.Instant;
  readonly organization: { readonly organizationId: bigint; readonly label: string | null } | null;
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly sido: IntakeTodayCodeRecord | null;
  readonly sigungu: IntakeTodayCodeRecord | null;
  readonly baseAmount: Money | null;
  readonly floorRate: BidRate | null;
  /** eaT 품목 분류 라벨(관측 문자열)이다. 응답에는 요청이 `include=item`일 때만 싣는다. */
  readonly itemLabel: string | null;
}

export interface IntakeTodayNoticeRecord extends IntakeTodayRowBase {
  readonly kind: "notices";
  readonly closesAt: Temporal.Instant | null;
  readonly opensAt: Temporal.Instant | null;
}

export interface IntakeTodayResultRecord extends IntakeTodayRowBase {
  readonly kind: "results";
  readonly openedAt: Temporal.Instant | null;
  readonly winner: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  readonly awardedBidRate: BaseRelativeBidRate | null;
  readonly listCount: number | null;
}

export type IntakeTodayRowRecord = IntakeTodayNoticeRecord | IntakeTodayResultRecord;

/** 그 날의 반열림 구간 `[from, until)`과 관측 시각이다. 관측 시각 뒤에 끝난 회차는 보지 않는다. */
export interface IntakeTodayWindow {
  readonly from: Temporal.Instant;
  readonly until: Temporal.Instant;
  readonly asOf: Temporal.Instant;
}

export interface IntakeTodayScope {
  readonly kind: IntakeTodayKind;
  readonly buildId: bigint | null;
  readonly window: IntakeTodayWindow;
}

export interface IntakeTodayPageQuery {
  readonly sidoId: bigint | null;
  readonly runId: string | null;
  /** 앞 쪽 마지막 줄의 공고 id다. */
  readonly cursor: bigint | null;
  /** 기본 읽기에서 회차마다 낼 줄 수다. `runId`가 있으면 쓰지 않는다. */
  readonly perRun: number;
  readonly limit: number;
}

export type IntakeTodayPage =
  | { readonly kind: "rows"; readonly rows: readonly IntakeTodayRowRecord[]; readonly hasMore: boolean }
  | { readonly kind: "cursor-missing" };

export interface IntakeTodayReader {
  /** 갈래가 읽는 mart의 활성 build 계보다. 없으면 null — 그때 줄은 없고 회차 띠만 있다. */
  activeBuild(kind: IntakeTodayKind): Promise<MartBuildLineage | null>;
  overview(scope: IntakeTodayScope): Promise<IntakeTodayOverviewRecord>;
  page(scope: IntakeTodayScope & { readonly buildId: bigint }, query: IntakeTodayPageQuery): Promise<IntakeTodayPage>;
}
