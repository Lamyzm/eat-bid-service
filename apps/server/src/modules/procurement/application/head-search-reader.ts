/**
 * @module 책임: 머리 찾기 칸(#938)이 읽는 port — 활성 회차 요약 build의 기관 목록과 공고번호 부분일치 — 와 그 record 꼴을 소유한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { CodeReferenceRecord } from "./auction-reader";

/** 기관 목록 한 줄이다. 이름은 기관 코드의 가장 나중 관측 라벨, `area`는 가장 최근 공고의 공고지역(시군구)이다. */
export interface OrganizationDirectoryEntry {
  readonly organizationId: bigint;
  readonly name: string;
  readonly area: CodeReferenceRecord | null;
  readonly lastAnnouncedAt: Temporal.Instant;
}

/** 한 build의 기관 목록이다. 같은 `buildId`면 같은 목록이라 그 동안은 다시 읽지 않는다. */
export interface OrganizationDirectory {
  readonly buildId: bigint;
  readonly entries: readonly OrganizationDirectoryEntry[];
}

export interface HeadSearchAuctionRecord {
  readonly auctionId: bigint;
  readonly displayBidNumber: string;
  readonly title: string;
  readonly organizationName: string | null;
  readonly deadlineAt: Temporal.Instant | null;
  readonly openedAt: Temporal.Instant | null;
}

export interface HeadSearchReader {
  /** 활성 회차 요약 build id다. 아직 빌드된 적이 없으면 null이다. */
  readActiveDirectoryBuildId(): Promise<bigint | null>;
  /** 그 build에 공고가 있는 모든 기관이다. 1만여 줄이고 라벨을 기관마다 짚어 수 초가 걸린다 — 부르는 쪽이 build 단위로 묶어 둔다. */
  readOrganizationDirectory(buildId: bigint): Promise<OrganizationDirectory>;
  /** 지금 열린 공고 가운데 공고번호가 `fragment`를 담는 것을 마감 가까운 순으로 `limit`개까지다. */
  findOpenAuctionsByBidNumber(fragment: string, asOf: Temporal.Instant, limit: number): Promise<readonly HeadSearchAuctionRecord[]>;
}
