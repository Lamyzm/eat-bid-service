/**
 * @module 책임: 서버가 뜰 때 이번 달 V6 전국 참여 수 집계를 뒤에서 한 번 읽어 캐시를 채운다(ADR 0124, #1004).
 *
 * 그 집계는 운영에서 약 2.5초이고 창(직전 석 달)마다 한 번만 읽는다(`CachedSegmentMarketReader`). 배포가 하루에도 여러 번이라 캐시가 빈 채로
 * 뜨면 배포마다 첫 넣을 공고 요청이 그만큼 기다린다. 그래서 뜨자마자 요청 밖에서 미리 읽는다. 실패해도 서버 기동을 막지 않는다 — 첫 요청이
 * 다시 읽을 뿐이다.
 */
import type { BidRate, Clock } from "@eatbid/domain";
import type { OnApplicationBootstrap } from "@nestjs/common";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { kstMonthOf } from "../domain/kst-month";
import { MARKET_POSITION_PICK } from "../domain/market-position-pick-table";
import { marketPickOpenedRange, marketPickWindowOf } from "./decide-market-pick";
import type { SegmentMarketReader } from "./segment-market-reader";

export class WarmSegmentParticipation implements OnApplicationBootstrap {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: SegmentMarketReader,
    private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    const window = marketPickWindowOf(kstMonthOf(this.clock.now()));
    const query = { floorRate: MARKET_POSITION_PICK.floorRate as BidRate, ...marketPickOpenedRange(window) };
    // 기다리지 않는다. 기동은 이 읽기와 무관하게 끝나야 한다.
    void this.snapshot.run((transaction) => this.reader.findParticipation(transaction, query)).catch(() => undefined);
  }
}
