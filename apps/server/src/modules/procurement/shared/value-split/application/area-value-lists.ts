/**
 * @module 책임: 지역마다 직전 석 달 공고로 만든 값 목록을 달마다 한 번 만들어 서버 process 안에 두고, 물은 공고의 목록을 내는 일을 소유한다(ADR 0147, #1434).
 *
 * 저장하지 않는다. 이미 준 값은 배정 기록에 남으므로 목록을 다시 만들어도 바뀌지 않는다. 목록은 공개된 개찰 결과로만 만들어 계정과 상관없이 같다.
 */
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { marketPickOpenedRange, marketPickWindowOf } from "../../../application/decide-market-pick";
import { kstMonthOf, type KstMonth } from "../../../domain/kst-month";
import { AREA_VALUE_LIST, NoticePools, type AreaNotice, type ListArea, type NoticePool } from "../domain/area-value-list";
import { splitGainOf, type DatedMarketRound } from "../domain/split-gain";

export interface AreaListReader {
  /** 창 `[openedFrom, openedBefore)`에서 개찰한, 값을 내는 하한율의 공고와 그 지역이다. */
  notices(snapshot: TransactionHandle, window: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant }): Promise<readonly AreaNotice[]>;
  /** 공고마다 경쟁 투찰이다. 우리가 값을 준 사업장이 그 공고에 넣은 투찰은 뺀다 — 넣으면 다음 달 목록이 우리가 준 값을 피해 다닌다. */
  rounds(snapshot: TransactionHandle, query: {
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<readonly DatedMarketRound[]>;
  /** 물은 공고의 지역이다. 관측하지 못한 공고는 map에 없다. */
  areasOf(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ListArea>>;
}

/** 공고 하나가 쓰는 목록과 그 근거다. */
export interface AreaValueList {
  /** 앞에 있는 칸을 먼저 준다. */
  readonly cells: readonly number[];
  /** 목록을 만든 지난 공고의 개찰 달 범위(`2026-09~2026-11`)와 공고 수다. */
  readonly basisPeriod: string;
  readonly noticeCount: number;
}

interface MonthLists {
  readonly month: KstMonth;
  readonly pools: Promise<NoticePools>;
  readonly lists: Map<string, Promise<AreaValueList>>;
}

export class AreaValueLists {
  #current: MonthLists | null = null;

  constructor(private readonly snapshot: UnitOfWork, private readonly reader: AreaListReader, private readonly clock: Clock) {}

  /** 이 공고가 쓰는 목록이다. 아직 만들지 않은 지역이면 그 지역만 만들고 기다린다. */
  async listFor(auctionAttemptId: bigint): Promise<AreaValueList> {
    const current = this.current();
    const [areas, pools] = await Promise.all([
      this.snapshot.run((handle) => this.reader.areasOf(handle, [auctionAttemptId])),
      current.pools,
    ]);
    return this.listOf(current, pools.poolFor(areas.get(auctionAttemptId) ?? null));
  }

  /** 지난 석 달에 공고가 있던 지역의 목록을 공고가 많은 지역부터 하나씩 만든다. 한 지역이 실패하면 `onFailure`로 알리고 다음 지역으로 간다. `stopped`가 참이면 멈춘다. */
  async warm(stopped: () => boolean, onFailure: (error: unknown) => void): Promise<void> {
    const current = this.current();
    const pools = await current.pools;
    for (const area of [...pools.areas, null]) {
      if (stopped()) return;
      await this.listOf(current, pools.poolFor(area)).catch(onFailure);
    }
  }

  /** 이번 달 목록이다. 달이 바뀌면 앞 달의 목록을 버리고 새로 시작한다. */
  private current(): MonthLists {
    const month = kstMonthOf(this.clock.now());
    if (this.#current?.month === month) return this.#current;
    const current: MonthLists = {
      month,
      pools: this.snapshot.run((handle) => this.reader.notices(handle, marketPickOpenedRange(marketPickWindowOf(month)))).then((notices) => new NoticePools(notices)),
      lists: new Map(),
    };
    this.#current = current;
    // 실패한 읽기를 남기면 달이 바뀔 때까지 같은 실패가 되풀이된다.
    current.pools.catch(() => { if (this.#current === current) this.#current = null; });
    return current;
  }

  private listOf(current: MonthLists, pool: NoticePool): Promise<AreaValueList> {
    const known = current.lists.get(pool.key);
    if (known !== undefined) return known;
    const list = this.make(current.month, pool);
    current.lists.set(pool.key, list);
    list.catch(() => current.lists.delete(pool.key));
    return list;
  }

  private async make(month: KstMonth, pool: NoticePool): Promise<AreaValueList> {
    // 이번 달 맞춤과 같은 창이다: 이번 달을 뺀 직전 석 달.
    const window = marketPickWindowOf(month);
    const basisPeriod = `${window.fromMonth}~${window.throughMonth}`;
    if (pool.auctionAttemptIds.length === 0) return { cells: [], basisPeriod, noticeCount: 0 };
    const rounds = await this.snapshot.run((handle) => this.reader.rounds(handle, { ...marketPickOpenedRange(window), auctionAttemptIds: pool.auctionAttemptIds }));
    const gain = splitGainOf(rounds);
    const cells: number[] = [];
    while (gain !== null && cells.length < AREA_VALUE_LIST.length) {
      // 큰 지역은 목록 하나를 고르는 데 0.1초가 넘는다. 칸마다 밀린 요청을 먼저 처리하게 한다.
      await new Promise((resolve) => setImmediate(resolve));
      const cell = gain.next(cells, () => false);
      if (cell === null) break;
      cells.push(cell);
    }
    return { cells, basisPeriod, noticeCount: rounds.length };
  }
}
