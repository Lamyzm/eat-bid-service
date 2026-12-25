/**
 * 계정 사업장 값(`DecideAccountValues`)을 시험에 넣는 두 꼴이다. 스위치가 꺼진 꼴은 저장소를 부르면 던진다 — 꺼진 서버가 배정 표를 읽지 않는다는
 * 것을 화면 시험이 함께 확인한다. 켜진 꼴은 메모리 저장소를 쓴다.
 */
import { DecideAccountValues } from "../src/modules/procurement/shared/value-split/application/decide-account-values";
import type {
  RecentBidderQuery,
  StoredValueSplitAssignment,
  ValueSplitQuery,
  ValueSplitState,
  ValueSplitStore,
} from "../src/modules/procurement/shared/value-split/application/value-split-store";
import type { TransactionHandle, UnitOfWork } from "../src/platform/database/unit-of-work";
import { valueReads } from "./value-reads.fixture";

const directTransactions: UnitOfWork = { run: (work) => work({} as TransactionHandle) };

const untouchable = () => Promise.reject(new Error("값 나누기가 꺼졌는데 배정 저장소를 불렀다"));

export function unsplitAccountValues(): DecideAccountValues {
  return new DecideAccountValues({ run: untouchable }, { read: untouchable, lock: untouchable, recentBidders: untouchable, append: untouchable }, valueReads(), false);
}

/** 배정을 메모리에 쌓는다. 사업자번호는 `numbers`(등록 사업장 번호 → 사업자번호)에서 찾는다. */
export class MemoryValueSplitStore implements ValueSplitStore {
  readonly assignments: StoredValueSplitAssignment[] = [];
  readonly shown = new Set<bigint>();
  readonly calls = { read: 0, lock: 0, append: 0 };
  /** 잠그는 순간에 다른 요청이 먼저 한 일을 흉내 낸다. */
  beforeLock: (() => void) | null = null;

  constructor(readonly numbers: Map<bigint, string>) {}

  read(_transaction: TransactionHandle, query: ValueSplitQuery): Promise<ValueSplitState> {
    this.calls.read += 1;
    const asked = this.assignments.filter((assignment) => query.auctionAttemptIds.includes(assignment.auctionAttemptId));
    return Promise.resolve({
      assignments: asked.filter((assignment) => assignment.workspaceId === query.workspaceId),
      elsewhere: asked.filter((assignment) => assignment.workspaceId !== query.workspaceId && query.businessNumbers.includes(assignment.businessNumber)),
      shownAuctionIds: new Set(query.auctionAttemptIds.filter((id) => this.shown.has(id))),
    });
  }

  lock(): Promise<void> {
    this.calls.lock += 1;
    this.beforeLock?.();
    this.beforeLock = null;
    return Promise.resolve();
  }

  /** 공고마다 최근 1년 그 지역·품목에 넣은 업체다. */
  readonly recent = new Map<bigint, ReadonlySet<bigint>>();
  readonly recentQueries: RecentBidderQuery[] = [];

  recentBidders(_transaction: TransactionHandle, query: RecentBidderQuery): Promise<ReadonlyMap<bigint, ReadonlySet<bigint>>> {
    this.recentQueries.push(query);
    return Promise.resolve(this.recent);
  }

  append(_transaction: TransactionHandle, input: Parameters<ValueSplitStore["append"]>[1]): Promise<void> {
    this.calls.append += 1;
    for (const assignment of input.assignments) {
      this.assignments.push({
        ...assignment,
        assignmentId: BigInt(this.assignments.length + 1),
        workspaceId: input.workspaceId,
        businessNumber: this.numbers.get(assignment.registeredBusinessId)!,
      });
    }
    return Promise.resolve();
  }
}

export function splitAccountValues(store: ValueSplitStore, reads = valueReads()): DecideAccountValues {
  return new DecideAccountValues(directTransactions, store, reads, true);
}
