// 금액 화면 use case 시험이 계정 이용권 판정(ADR 0089 결정 1)을 DB 없이 고정하는 stub이다.
import type {
  AmountWithheldReason,
  AuctionAmountAccess,
  CheckAuctionAmountAccess,
} from "../src/modules/entitlement/application/auction-amount-access";
import type { AccountPassReader } from "../src/modules/entitlement/application/account-pass-store";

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
        result.set(id, reason === undefined ? { kind: "granted" } : { kind: "withheld", reason });
      }
      return result;
    },
  };
}

/** 모든 공고를 막는다. 이용권이 없는 계정이다. */
export function noSeatGate(): AmountAccessGate {
  return {
    forWorkspace: async (input) =>
      new Map(input.auctionAttemptIds.map((id): [bigint, AuctionAmountAccess] => [id, { kind: "withheld", reason: "no-seat" }])),
  };
}

/**
 * HTTP 시험용 이용권 읽기다. `holders`에 든 계정만 지금 이용권이 있다. 판정 규칙(`CheckAuctionAmountAccess`)은 실제 것을 그대로 지난다.
 */
export function accountPassReaderFor(holders: readonly bigint[]): AccountPassReader {
  return { holdsActivePass: async ({ workspaceId }) => holders.includes(workspaceId) };
}
