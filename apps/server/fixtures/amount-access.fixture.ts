// 금액 화면 use case 시험이 계정 이용권과 자리 판정(ADR 0089 결정 1, ADR 0156 결정 1)을 DB 없이 고정하는 stub이다.
import type {
  AmountWithheldReason,
  AuctionAmountAccess,
  CheckAuctionAmountAccess,
} from "../src/modules/entitlement/application/auction-amount-access";
import type { AccountPassReader } from "../src/modules/entitlement/application/account-pass-store";
import type { NoticeSeatReader } from "../src/modules/entitlement/shared/notice-seats/application/notice-seat-reader";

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

/**
 * HTTP 시험용 이용권·자리 읽기다. 모든 계정이 `seatCodes` 자리에 들었고, 공고의 참가제한지역은 `noticeCodes`에 적는다. 적지 않은 공고는 첫 자리 지역에
 * 열린다. 이용권은 `passes`가 답하고, 주지 않으면 모든 계정이 지금 이용권을 가졌다.
 */
export function noticeSeatReaderFor(
  seatCodes: readonly string[] = ["15653"],
  noticeCodes: ReadonlyMap<bigint, readonly string[]> = new Map(),
  passes: AccountPassReader = { holdsActivePass: async () => true },
): NoticeSeatReader {
  const seats = { kind: "areas", areaCodes: seatCodes } as const;
  return {
    readNotices: async ({ workspaceId, auctionAttemptIds, at }) => ({
      holdsPass: await passes.holdsActivePass({ workspaceId, at }),
      seats,
      areaCodesByNotice: new Map(auctionAttemptIds.map((id) => [id, noticeCodes.get(id) ?? seatCodes.slice(0, 1)])),
    }),
    readCatalog: async () => ({ seats, areas: [...new Set([...seatCodes, ...[...noticeCodes.values()].flat()])].map((code) => ({ codeValueId: BigInt(code), code })) }),
  };
}
