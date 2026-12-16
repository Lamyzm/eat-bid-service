/**
 * @module 책임: V6 시장 참여 수 집계(`findParticipation`)를 창마다 프로세스 안에 한 번만 읽어 두는 꾸밈을 소유한다(ADR 0122 Consequences).
 *
 * 그 집계는 업체와 무관하고 운영에서 한 번에 약 2.5초다. 넣을 공고를 열 때마다 업체마다 읽으면 화면이 그만큼 느려지므로 같은 창(직전 석 달,
 * 달마다 바뀜)이면 처음 읽은 표를 다시 쓴다. 달 안에서 늦게 들어온 개찰이 표에 빠질 수 있지만, 같은 달 같은 공고의 값이 요청마다 흔들리지
 * 않는 편이 낫다 — 창이 바뀌는 다음 달 첫 요청에 새로 읽는다. 업체 공고·대상 공고 읽기는 그대로 넘긴다.
 */
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { SegmentMarketReader, SegmentTarget, SegmentWindowQuery } from "../../application/segment-market-reader";
import type { ParticipationTable, SegmentRound } from "../../domain/segment-position-pick";

/** 창 둘(이번 달과 성적·다시 매기기가 볼 수 있는 앞 달)이면 충분하다. 넘으면 가장 오래된 창부터 버린다. */
const MAX_WINDOWS = 2;

export class CachedSegmentMarketReader implements SegmentMarketReader {
  private readonly participation = new Map<string, Promise<ParticipationTable>>();

  constructor(private readonly inner: SegmentMarketReader) {}

  findFirmRounds(
    snapshot: TransactionHandle,
    query: SegmentWindowQuery & { readonly supplierPartyId: bigint },
  ): Promise<readonly SegmentRound[]> {
    return this.inner.findFirmRounds(snapshot, query);
  }

  findTargets(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<readonly SegmentTarget[]> {
    return this.inner.findTargets(snapshot, auctionAttemptIds);
  }

  findParticipation(snapshot: TransactionHandle, query: SegmentWindowQuery): Promise<ParticipationTable> {
    const key = `${query.floorRate}|${query.openedFrom.toString()}|${query.openedBefore.toString()}`;
    const cached = this.participation.get(key);
    if (cached !== undefined) return cached;
    const loading = this.inner.findParticipation(snapshot, query);
    this.participation.set(key, loading);
    // 읽기가 실패하면 기억하지 않는다. 다음 요청이 다시 읽는다.
    loading.catch(() => this.participation.delete(key));
    while (this.participation.size > MAX_WINDOWS) {
      const oldest = this.participation.keys().next().value;
      if (oldest === undefined) break;
      this.participation.delete(oldest);
    }
    return loading;
  }
}
