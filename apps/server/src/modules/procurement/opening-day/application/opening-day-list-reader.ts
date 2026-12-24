/**
 * @module 책임: 개찰일 목록 둘(전체 공고, 내가 넣은 공고)이 날짜와 공고지역 시도마다 공고 수를 읽는 port를 소유한다. 공고를 고르는 규칙은 하루 응답과
 * 같다 — 달력의 수와 그날을 열었을 때의 수가 달라지지 않게 한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { KstDate } from "../../domain/kst-day";

/** 날짜 하나, 시도 하나의 공고 수다. 시도를 번역하지 못한 공고는 `sidoCodeValueId`가 null이다. */
export interface OpeningDaySidoCountRecord {
  readonly day: KstDate;
  readonly sidoCodeValueId: bigint | null;
  readonly count: number;
}

export interface OpeningDayListFactsRecord {
  /** 활성 회차 요약 build다. 없으면 목록이 비고, 그 사실이 null로 드러난다. */
  readonly lineage: MartBuildLineage | null;
  readonly counts: readonly (OpeningDaySidoCountRecord & { readonly awardedCount: number })[];
  readonly regions: readonly CodeReferenceRecord[];
}

export interface MyOpeningDayListFactsRecord {
  readonly counts: readonly OpeningDaySidoCountRecord[];
  readonly regions: readonly CodeReferenceRecord[];
}

/** `publishedThrough`는 명단을 열어도 되는 가장 늦은 개찰 예정 시각이다(`latestPublishedOpening`). */
export type OpeningDayListWindow = AuctionLedgerWindow & { readonly publishedThrough: Temporal.Instant };

export interface OpeningDayListReader {
  /** 창 안의 모든 공고를 센다. `awardedCount`에는 명단이 공개된 공고만 든다. */
  list(snapshot: TransactionHandle, input: OpeningDayListWindow): Promise<OpeningDayListFactsRecord>;
  /** 업체들이 넣었고 명단이 공개된 공고를 센다. 업체 여럿이 넣은 공고도 1건이다. */
  listOwn(snapshot: TransactionHandle, input: OpeningDayListWindow & {
    readonly buildId: bigint;
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<MyOpeningDayListFactsRecord>;
}
