/** @module 책임: 열린 공고 요약 use case가 기준 시각을 clock에서 한 번 읽어 reader query로 옮기는 경계를 소유한다. */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { Effect } from "effect";
import type { Clock } from "@eatbid/domain";

import { ProcurementDependencyUnavailable } from "./failures";
import type { OpenAuctionNarrowing } from "./open-auction-reader";
import type {
  OpenAuctionSummaryQuery,
  OpenAuctionSummaryReader,
  OpenAuctionSummaryRecord,
} from "./open-auction-summary-reader";

/** HTTP query에서 온 조회 입력이다. 기준 시각은 여기 없고 use case가 clock에서 읽어 옮긴다. */
export interface SummarizeOpenAuctionsInput extends OpenAuctionNarrowing {
  readonly sidoCodeValueId: bigint | null;
  readonly sigunguCodeValueIds: readonly bigint[] | null;
  /** 시도 축이 걸렸을 때 공고지역 미관측 행을 함께 낼지다. 목록과 요약이 같은 술어를 쓴다(EAT-260). */
  readonly includeUnknownRegion: boolean;
  readonly eligibilityAreaCodeValueIds: readonly bigint[] | null;
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
  readonly searchText: string | null;
  readonly baseAmountMin: string | null;
  readonly baseAmountMax: string | null;
  readonly calendarFrom: string;
  readonly calendarTo: string;
  /** 넣을 공고 펼침판의 마감 달력일·게시일 거름이다(#1246). 목록과 같은 술어다. */
  readonly closesOnKst?: string | null;
  readonly announcedOnKst?: string | null;
  /** 칩·막대 수(`include=facets`)다. 묻지 않으면 세지 않는다. */
  readonly facets?: OpenAuctionSummaryQuery["facets"];
}

/**
 * presenter가 응답 meta에 기준 시각과 달력 창을 되돌려 실어야 수치가 어느 코호트의 것인지 응답만으로
 * 재현된다(AGENTS 7). 그래서 요약과 함께 reader에 실제로 넘긴 query를 돌려준다.
 */
export interface OpenAuctionSummaryResult {
  readonly query: OpenAuctionSummaryQuery;
  readonly summary: OpenAuctionSummaryRecord;
}

export class SummarizeOpenAuctions {
  constructor(private readonly reader: OpenAuctionSummaryReader, private readonly clock: Clock) {}

  execute(input: SummarizeOpenAuctionsInput): Effect.Effect<
    OpenAuctionSummaryResult,
    ProcurementDependencyUnavailable,
    never
  > {
    // 목록과 같은 규칙이다. 주입된 clock을 요청당 한 번만 읽어 탭·달력·조건 줄이 같은 기준 시각을 쓴다.
    const query: OpenAuctionSummaryQuery = { ...input, asOf: this.clock.now() };
    return Effect.tryPromise({
      try: () => this.reader.summarizeOpen(query),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.map((summary) => ({ query, summary })));
  }
}
