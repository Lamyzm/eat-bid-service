/**
 * @module 책임: 머리 찾기 칸 use case(#938) — 검색어 한 줄을 참가제한지역·학교·공고번호 묶음 각 다섯 줄로 고르고 순서를 정하는 규칙 — 을 소유한다.
 */
import { HEAD_SEARCH_BID_NUMBER_MIN_DIGITS, HEAD_SEARCH_GROUP_LIMIT } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { CodeReferenceRecord } from "./auction-reader";
import type { EligibilityAreaReader } from "./eligibility-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type {
  BidNumberLookup,
  HeadSearchAuctionRecord,
  HeadSearchReader,
  OrganizationDirectory,
  OrganizationDirectoryEntry,
} from "./head-search-reader";

export interface HeadSearchRecord {
  readonly asOf: Temporal.Instant;
  readonly areas: readonly CodeReferenceRecord[];
  readonly organizations: readonly OrganizationDirectoryEntry[];
  readonly auctions: readonly HeadSearchAuctionRecord[];
}

/** 기관 목록 읽기다. build 단위로 묶어 두는 장식자가 이 port를 구현한다 — use case는 묶음 여부를 모른다. */
export interface OrganizationDirectorySource {
  read(): Promise<OrganizationDirectory | null>;
}

/** 비교 열쇠다. 띄어쓰기·대소문자·`/`(eaT 지역 라벨의 시도/시군구 구분)를 지운다 — "경남 김해"와 "경남/김해시"가 만나게 한다. */
export function searchKey(text: string): string {
  return text.normalize("NFC").toLocaleLowerCase("ko-KR").replace(/[\s/]+/gu, "");
}

/** 같은 이름 0, 이름이 검색어로 시작 1, 담기만 2, 안 맞으면 null이다. 지역은 `시도/시군구` 조각 하나하나와 견준다. */
function matchRank(name: string, key: string, parts: readonly string[] = [name]): number | null {
  const whole = searchKey(name);
  if (!whole.includes(key)) return null;
  const pieces = parts.map(searchKey);
  if (whole === key || pieces.includes(key)) return 0;
  if (whole.startsWith(key) || pieces.some((piece) => piece.startsWith(key))) return 1;
  return 2;
}

/**
 * 참가제한지역이다. 목록 순서(시도 전체 → 그 시군구)를 같은 등급 안의 순서로 쓴다 — "경남"을 치면 `경남/전체`가 먼저 선다. 라벨이 없는 코드는
 * 이름으로 찾을 수 없어 뺀다.
 */
export function matchAreas(areas: readonly CodeReferenceRecord[], text: string): CodeReferenceRecord[] {
  const key = searchKey(text);
  return areas
    .flatMap((area, order) => {
      if (area.label === null) return [];
      const rank = matchRank(area.label, key, area.label.split("/"));
      return rank === null ? [] : [{ area, rank, order }];
    })
    .sort((left, right) => left.rank - right.rank || left.order - right.order)
    .slice(0, HEAD_SEARCH_GROUP_LIMIT)
    .map(({ area }) => area);
}

/** 학교다. 같은 등급이면 최근에 공고를 낸 기관이 먼저다 — 지금 거래가 있는 학교를 찾는 일이 많다. 마지막은 id로 닫아 같은 입력에 같은 순서다. */
export function matchOrganizations(entries: readonly OrganizationDirectoryEntry[], text: string): OrganizationDirectoryEntry[] {
  const key = searchKey(text);
  return entries
    .flatMap((entry) => {
      const rank = matchRank(entry.name, key);
      return rank === null ? [] : [{ entry, rank }];
    })
    .sort((left, right) =>
      left.rank - right.rank
      || right.entry.lastAnnouncedAt.epochMilliseconds - left.entry.lastAnnouncedAt.epochMilliseconds
      || (left.entry.organizationId < right.entry.organizationId ? -1 : left.entry.organizationId > right.entry.organizationId ? 1 : 0))
    .slice(0, HEAD_SEARCH_GROUP_LIMIT)
    .map(({ entry }) => entry);
}

/**
 * 공고번호 찾기 열쇠다. 일련 조각 여섯 자리만 쳤거나(`706941`), 공고번호를 앞에서부터 일련 조각까지 옮겨 적었을 때(`E261215-706941`,
 * `E261215-706941-0`)만 낸다. 그 밖의 숫자(날짜 조각만, 다섯 자리)는 공고 수천 건에 걸려 뜻이 없어 찾지 않는다. 학교 이름을 친 검색은 공고 표를
 * 읽지 않는다.
 */
export function bidNumberLookup(text: string): BidNumberLookup | null {
  const compact = text.replace(/\s+/gu, "").toUpperCase();
  const serialOnly = new RegExp(`^[0-9]{${HEAD_SEARCH_BID_NUMBER_MIN_DIGITS.toString()}}$`, "u");
  if (serialOnly.test(compact)) return { serial: compact, prefix: null };
  const written = /^E[0-9]{6}-([0-9]{6})(?:-[0-9]{0,3})?$/u.exec(compact);
  return written?.[1] === undefined ? null : { serial: written[1], prefix: compact };
}

/**
 * 세 묶음을 함께 찾는다. 공개 코드·기관·공고만 읽으므로 계정을 묻지 않는다. 한 묶음을 못 읽으면 요청 전체를 의존성 실패(503)로 닫는다 — 빈
 * 묶음은 "맞는 것이 없다"는 뜻이라 읽기 실패를 빈 묶음으로 숨기지 않는다(AGENTS 3).
 */
export class SearchHead {
  constructor(
    private readonly areas: EligibilityAreaReader,
    private readonly directory: OrganizationDirectorySource,
    private readonly reader: HeadSearchReader,
    private readonly clock: Clock,
  ) {}

  execute(text: string): Effect.Effect<HeadSearchRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        const lookup = bidNumberLookup(text);
        const [catalog, directory, auctions] = await Promise.all([
          this.areas.listAreas(),
          this.directory.read(),
          lookup === null ? Promise.resolve([]) : this.reader.findAuctionsByBidNumber(lookup, HEAD_SEARCH_GROUP_LIMIT),
        ]);
        return {
          asOf,
          areas: matchAreas(catalog.groups.flatMap((group) => [group.all, ...group.parts]), text),
          organizations: matchOrganizations(directory?.entries ?? [], text),
          auctions,
        };
      },
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }
}
