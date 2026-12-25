/**
 * 계정 사업장 값(`DecideAccountValues`)을 시험에 넣는 세 꼴이다: 꺼짐, 한 계정 안에서 나눔, 공고 전체로 나눔. 나누는 꼴은 메모리 저장소를 쓴다. 꺼진 꼴에는
 * 저장소가 없어 배정 표를 읽을 길이 없다.
 */
import { AccountSplit } from "../src/modules/procurement/shared/value-split/application/account-split";
import type { AreaValueList } from "../src/modules/procurement/shared/value-split/application/area-value-lists";
import { DecideAccountValues } from "../src/modules/procurement/shared/value-split/application/decide-account-values";
import { NoticeSplit } from "../src/modules/procurement/shared/value-split/application/notice-split";
import type {
  NoticeSplitStore,
  RecentBidderQuery,
  StoredValueSplitAssignment,
  ValueSplitQuery,
  ValueSplitState,
  ValueSplitStore,
} from "../src/modules/procurement/shared/value-split/application/value-split-store";
import type { TransactionHandle, UnitOfWork } from "../src/platform/database/unit-of-work";
import { valueReads } from "./value-reads.fixture";

const directTransactions: UnitOfWork = { run: (work) => work({} as TransactionHandle) };

export function unsplitAccountValues(): DecideAccountValues {
  return new DecideAccountValues(valueReads(), null);
}

/** 배정을 메모리에 쌓는다. 사업자번호는 `numbers`(등록 사업장 번호 → 사업자번호)에서 찾는다. */
export class MemoryValueSplitStore implements ValueSplitStore, NoticeSplitStore {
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

  readNotice(_transaction: TransactionHandle, auctionAttemptId: bigint): Promise<readonly StoredValueSplitAssignment[]> {
    this.calls.read += 1;
    return Promise.resolve(this.assignments.filter((assignment) => assignment.auctionAttemptId === auctionAttemptId));
  }

  lockNotice(): Promise<void> {
    return this.lock();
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
      // DB의 `value_split_assignment_sequence_key`와 같다. 메모리가 받아 주면 운영에서만 거절되는 배정을 시험이 놓친다.
      const taken = this.assignments.some((stored) => stored.workspaceId === input.workspaceId && stored.auctionAttemptId === assignment.auctionAttemptId
        && stored.baseAmount.amount === assignment.baseAmount.amount && stored.sequence === assignment.sequence);
      if (taken) return Promise.reject(new Error("한 계정의 같은 공고·기초금액에 같은 순번이 두 번 쓰였다"));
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
  return new DecideAccountValues(reads, new AccountSplit(directTransactions, store));
}

export const AREA_LIST: AreaValueList = { cells: [9990, 9950, 10030, 9970, 10010, 9930, 9910, 10050], basisPeriod: "2026-09~2026-11", noticeCount: 240 };

export function noticeAccountValues(store: NoticeSplitStore, list: AreaValueList | Error = AREA_LIST, reads = valueReads()): DecideAccountValues {
  const lists = { listFor: () => list instanceof Error ? Promise.reject(list) : Promise.resolve(list) };
  return new DecideAccountValues(reads, new NoticeSplit(directTransactions, store, lists));
}
