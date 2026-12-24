/**
 * @module 책임: 업체 장부 조회를 닫힌 달 몫과 이번 달 몫으로 나눠, 닫힌 달 몫만 (업체, 창, 회차 요약 기준) 키로 프로세스 안에서
 * 재사용하는 port 장식자이며, 그 나누는 경계와 재사용 수명을 소유한다(ADR 0113 결정 3).
 *
 * 장부 창은 늘 "지금"에서 끝나므로 창을 통째로 키로 쓰면 같은 질문이 두 번 오지 않는다. 회차 줄은 개찰 시각 하나로 어느 몫에 드는지가
 * 정해지고 SQL이 개찰 시각 오름차순으로 내므로, 닫힌 달 몫 뒤에 이번 달 몫을 붙이면 창 전체를 한 번에 읽은 것과 같은 줄이 같은 순서로
 * 나온다. 무거운 것은 지난 달들의 명단 집계이고, 이번 달 몫은 한 달이라 늘 새로 읽는다.
 */
import { Temporal, minutes, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";
import { roundSummaryBasisKey, type RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type {
  AccountPassPeriod,
  AuctionLedgerFactRecord,
  AuctionLedgerReader,
  AuctionLedgerWindow,
} from "../../application/auction-ledger-reader";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import { kstMonthOf, kstMonthStart } from "../../domain/kst-month";
import { BoundedLifetimeCache } from "./bounded-lifetime-cache";

/**
 * 키에 활성 build와 그 뒤에 끝난 발행의 수가 들어가므로 회차 요약이 바뀌면 저절로 새로 읽는다. 수명은 그 밖의 정정 — 같은 revision에 늦게 붙는 낙찰 결정·단독입찰
 * 코드처럼 core에서 바로 붙이는 칸 — 이 보이기까지의 상한이다. 명단 재사용과 같은 수집 주기 15분이다.
 */
const ENTRY_LIFETIME: ElapsedMilliseconds = minutes(15);

/**
 * 업체 × 창 수의 상한이다. 넘으면 가장 오래 안 쓴 것부터 버린다. 정확성이 아니라 메모리 상한만 정한다. 항목 하나는 업체 한 곳의
 * 한 해 장부(운영 2026년 389~907줄, 줄당 1KB 안팎)라 60개면 수십 MB 안이다. 운영자 업체 장부는 전국 어느 업체든 열 수 있어
 * 이 재사용을 쓰지 않는다(모듈 배선) — 쓰면 사장님 장부를 밀어내고 상한이 업체 수만큼 필요해진다.
 */
const MAX_ENTRIES = 60;

export class CachedAuctionLedgerReader implements AuctionLedgerReader {
  readonly #closedMonths: BoundedLifetimeCache<readonly AuctionLedgerFactRecord[]>;

  constructor(
    private readonly source: AuctionLedgerReader,
    private readonly clock: Clock,
    lifetime: ElapsedMilliseconds = ENTRY_LIFETIME,
    maxEntries: number = MAX_ENTRIES,
  ) {
    this.#closedMonths = new BoundedLifetimeCache(clock, lifetime, maxEntries);
  }

  roundSummaryBasis(snapshot: TransactionHandle): Promise<RoundSummaryBasis | null> {
    return this.source.roundSummaryBasis(snapshot);
  }

  findCodeReferences(snapshot: TransactionHandle, codeValueIds: readonly bigint[]): Promise<ReadonlyMap<bigint, CodeReferenceRecord>> {
    return this.source.findCodeReferences(snapshot, codeValueIds);
  }

  /**
   * 넣어 두는 값은 업체 하나의 공개 개찰 사실뿐이고 키에 요청한 워크스페이스가 없다. 이 업체를 볼 수 있는지는 이 메서드를 부르기 전에
   * use case가 등록 사업장·번호 연결로 판정하므로, 재사용이 있어도 볼 수 없는 업체의 줄을 받는 길은 생기지 않는다.
   */
  async findBySupplier(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyId: bigint; readonly withWinner?: boolean },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    const boundary = kstMonthStart(kstMonthOf(this.clock.now()));
    // 창이 이번 달 안에서 시작하면 닫힌 달 몫이 없다.
    if (Temporal.Instant.compare(input.openedFrom, boundary) >= 0) return this.source.findBySupplier(snapshot, input);
    const basis = await this.source.roundSummaryBasis(snapshot);
    // build가 없으면 장부가 비어 있다. 비어 있음을 넣어 두면 첫 build가 생긴 뒤에도 수명 동안 비어 보인다.
    if (basis === null) return this.source.findBySupplier(snapshot, input);

    const closedBefore = Temporal.Instant.compare(input.openedBefore, boundary) <= 0 ? input.openedBefore : boundary;
    const key = [
      input.supplierPartyId.toString(10),
      input.openedFrom.toString(),
      closedBefore.toString(),
      roundSummaryBasisKey(basis),
      // 낙찰 업체를 읽은 줄과 안 읽은 줄은 모양이 다르다. 한 키로 나눠 쓰면 먼저 넣은 쪽의 모양이 다른 호출자에게 간다.
      input.withWinner === true ? "winner" : "plain",
    ].join("|");
    let closed = this.#closedMonths.get(key);
    if (closed === undefined) {
      // 같은 배열을 여러 요청이 나눠 받는다. 한 호출자가 정렬·추가로 바꾸면 다른 사람 응답이 수명 동안 오염되므로 얼려 둔다.
      closed = freezeFacts(await this.source.findBySupplier(snapshot, { ...input, openedBefore: closedBefore }));
      this.#closedMonths.set(key, closed);
    }
    if (Temporal.Instant.compare(input.openedBefore, boundary) <= 0) return closed;
    const open = await this.source.findBySupplier(snapshot, { ...input, openedFrom: boundary });
    return [...closed, ...open];
  }

  findByOrganization(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & {
      readonly organizationId: bigint;
      readonly supplierPartyIds: readonly bigint[];
      readonly withWinner: boolean;
    },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    return this.source.findByOrganization(snapshot, input);
  }

  organizationExists(snapshot: TransactionHandle, organizationId: bigint): Promise<boolean> {
    return this.source.organizationExists(snapshot, organizationId);
  }

  /** 이용권 기간은 워크스페이스의 사용자 상태라 재사용하지 않는다. */
  listPassPeriods(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly AccountPassPeriod[]> {
    return this.source.listPassPeriods(snapshot, workspaceId);
  }
}

function freezeFacts(facts: readonly AuctionLedgerFactRecord[]): readonly AuctionLedgerFactRecord[] {
  for (const fact of facts) Object.freeze(fact);
  return Object.freeze([...facts]);
}
