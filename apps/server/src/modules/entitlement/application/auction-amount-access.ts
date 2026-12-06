/**
 * @module 책임: 요청 워크스페이스가 공고마다 추천 금액을 받을 수 있는지를 공고 배정(ADR 0071 결정 2·3·9)으로 판정하는 use case와
 * 그 판정 결과 어휘를 소유한다. 금액을 내는 화면(오늘 투찰·공고 상세·확장 패널)이 모두 이 한 곳으로 묻는다.
 */
import type { Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { AssignAuctionAmount } from "./assign-auction-amount";
import type { SeatAssignmentStore } from "./seat-assignment-store";

/**
 * 금액을 내지 않는 까닭이다. `no-seat`은 요청 워크스페이스에 그 공고에 걸친 활성 자리가 없다는 뜻이고(자리가 아예 없는 경우 포함),
 * `other-workspace`는 걸친 자리는 있지만 다른 워크스페이스가 먼저 맡았다는 뜻이다. `unavailable`은 판정·기록이 실패했거나
 * 공고가 그 사이 사라져 판정하지 못한 것이다 — 모르는 것을 받을 수 있다고 추측하지 않는다(AGENTS 3).
 */
export type AmountWithheldReason = "no-seat" | "other-workspace" | "no-item" | "closed" | "deadline-unknown" | "unavailable";

export type AuctionAmountAccess =
  | { readonly kind: "granted"; readonly marketSeatId: bigint }
  | { readonly kind: "withheld"; readonly reason: AmountWithheldReason };

/**
 * 한 요청이 배정을 동시에 몇 공고까지 돌릴지다. 공고마다 읽기 둘과 쓰기 하나가 나가므로, 오늘 투찰 한 번이 연결 풀을 혼자 다 쓰지
 * 않게 작게 둔다.
 */
const ASSIGN_CONCURRENCY = 4;

/**
 * 권한 경계다. 금액 경로는 결과가 `granted`인 공고에만 금액을 싣는다. 배정 쓰기가 실패하면 `AssignAuctionAmount`가 이미
 * `unavailable`로 닫으므로 여기서도 실패는 던지지 않고 `withheld`로 닫는다(fail-closed).
 *
 * 요청 워크스페이스가 활성 자리를 하나도 갖지 않으면 공고마다 배정하지 않는다. 그 워크스페이스는 어느 공고도 맡을 수 없으니
 * 금액을 받지 못하는 결론은 같고, 다른 워크스페이스 몫의 배정 줄을 이 요청이 대신 쓰며 연결을 쓸 이유가 없다.
 */
export class CheckAuctionAmountAccess {
  constructor(
    private readonly store: SeatAssignmentStore,
    private readonly assign: Pick<AssignAuctionAmount, "execute">,
    private readonly clock: Clock,
  ) {}

  async forWorkspace(input: {
    readonly workspaceId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, AuctionAmountAccess>> {
    const result = new Map<bigint, AuctionAmountAccess>();
    const ids = [...new Set(input.auctionAttemptIds)];
    if (ids.length === 0) return result;

    let holds: boolean;
    try {
      holds = await this.store.holdsActiveSeat({ workspaceId: input.workspaceId, at: this.clock.now() });
    } catch {
      for (const id of ids) result.set(id, { kind: "withheld", reason: "unavailable" });
      return result;
    }
    if (!holds) {
      for (const id of ids) result.set(id, { kind: "withheld", reason: "no-seat" });
      return result;
    }

    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < ids.length) {
        const id = ids[next++]!;
        result.set(id, await this.one(input.workspaceId, id));
      }
    };
    await Promise.all(Array.from({ length: Math.min(ASSIGN_CONCURRENCY, ids.length) }, worker));
    return result;
  }

  private async one(workspaceId: bigint, auctionAttemptId: bigint): Promise<AuctionAmountAccess> {
    const assignment = await Effect.runPromise(this.assign.execute({ auctionAttemptId }));
    switch (assignment.kind) {
      case "assigned":
        return assignment.workspaceId === workspaceId
          ? { kind: "granted", marketSeatId: assignment.marketSeatId }
          : { kind: "withheld", reason: "other-workspace" };
      case "unassigned":
        // 열린 공고 목록에서 고른 공고가 판정 순간 사라졌다면(not-found) 받을 수 있다고 볼 근거가 없다.
        return { kind: "withheld", reason: assignment.reason === "not-found" ? "unavailable" : assignment.reason };
      case "unavailable":
        return { kind: "withheld", reason: "unavailable" };
    }
  }
}
