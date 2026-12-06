// 금액 화면 use case 시험이 공고 배정 판정(ADR 0071 결정 9)을 DB 없이 고정하는 stub이다.
import type {
  AmountWithheldReason,
  AuctionAmountAccess,
  CheckAuctionAmountAccess,
} from "../src/modules/entitlement/application/auction-amount-access";
import type { SeatAssignmentStore } from "../src/modules/entitlement/application/seat-assignment-store";

export type AmountAccessGate = Pick<CheckAuctionAmountAccess, "forWorkspace">;

/**
 * `withheld`에 적은 공고만 그 까닭으로 막고 나머지는 모두 받는다. `asked`를 주면 판정에 물은 (워크스페이스, 공고 목록)을 모은다.
 */
export function amountAccessGate(options: {
  readonly withheld?: ReadonlyMap<bigint, AmountWithheldReason>;
  readonly asked?: { readonly workspaceId: bigint; readonly auctionAttemptIds: readonly bigint[] }[];
  readonly events?: string[];
} = {}): AmountAccessGate {
  return {
    forWorkspace: async (input) => {
      options.asked?.push({ workspaceId: input.workspaceId, auctionAttemptIds: [...input.auctionAttemptIds] });
      options.events?.push("assign");
      const result = new Map<bigint, AuctionAmountAccess>();
      for (const id of input.auctionAttemptIds) {
        const reason = options.withheld?.get(id);
        result.set(id, reason === undefined ? { kind: "granted", marketSeatId: 1n } : { kind: "withheld", reason });
      }
      return result;
    },
  };
}

/** 모든 공고를 막는다. 자리가 없는 워크스페이스다. */
export function noSeatGate(): AmountAccessGate {
  return {
    forWorkspace: async (input) =>
      new Map(input.auctionAttemptIds.map((id): [bigint, AuctionAmountAccess] => [id, { kind: "withheld", reason: "no-seat" }])),
  };
}

/**
 * HTTP 시험용 배정 저장소다. `holder`가 있으면 그 워크스페이스가 어느 공고든 이미 확정 배정을 가진 것처럼 답하고, `null`이면 활성
 * 자리를 가진 워크스페이스가 없다. `seatHolders`는 활성 자리를 가진 워크스페이스다(맡은 곳과 다를 수 있다). 판정 규칙과 배정
 * use case는 실제 것을 그대로 지난다.
 */
export function seatAssignmentStoreHeldBy(
  holder: bigint | null,
  seatHolders: readonly bigint[] = holder === null ? [] : [holder],
): SeatAssignmentStore {
  const current = holder === null ? null : { assignmentId: 1n, workspaceId: holder, marketSeatId: 1n, kind: "confirmed" as const };
  return {
    holdsActiveSeat: async ({ workspaceId }) => seatHolders.includes(workspaceId),
    readBasis: async ({ at }) => ({
      basisObservationId: 1n,
      situation: { at, hasItem: true, deadlineAt: null, coveringSeats: [], current },
    }),
    readCurrent: async () => current,
    take: async () => undefined,
    handOver: async () => undefined,
    vacate: async () => undefined,
  };
}
