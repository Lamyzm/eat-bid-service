/**
 * @module 책임: 요청 계정이 공고마다 값을 받는지를 계정 이용권과 자리 지역으로 판정하는 use case와 그 판정 결과 어휘를 소유한다(ADR 0089 결정 1·3,
 * ADR 0155 결정 1). 금액을 내는 화면(넣을 공고·공고 상세·확장 패널)이 모두 이 한 곳으로 묻는다.
 *
 * 옛 시장 자리와 공고 배정 표는 읽지도 쓰지도 않는다. 여기서 말하는 자리는 계정 자리(`app.account_seat`, ADR 0152)다.
 */
import type { Clock } from "@eatbid/domain";

import type { NoticeSeatReader } from "../shared/notice-seats/application/notice-seat-reader";
import { opensInSeats } from "../shared/notice-seats/domain/notice-seats";
import type { AccountPassReader } from "./account-pass-store";

/**
 * 금액을 내지 않는 까닭이다. `no-seat`는 "이 계정은 지금 이용권이 없다"를 싣는 옛 낱말이다(ADR 0089). `out-of-seat`는 이용권은 있지만 공고가 이 계정의
 * 자리에 열리지 않는 것이다. 응답 계약의 enum에는 없는 서버 안의 낱말이라 응답을 만드는 쪽이 옛 낱말이나 칸의 상태로 옮긴다. 응답이 strict라 새 값을
 * 내보내면 배포된 web이 응답을 통째로 거부한다. `unavailable`은 판정이 실패한 것이다. 모르는 것을 받을 수 있다고 추측하지 않는다(AGENTS 3). 나머지
 * 넷은 옛 배정 판정이 쓰던 값이고 이 판정은 내지 않는다.
 */
export type AmountWithheldReason =
  | "no-seat" | "out-of-seat" | "other-workspace" | "no-item" | "closed" | "deadline-unknown" | "unavailable";

export type AuctionAmountAccess =
  | { readonly kind: "granted" }
  | { readonly kind: "withheld"; readonly reason: AmountWithheldReason };

/** 이용권은 있는데 공고가 자리 밖인가다. 화면마다 이 까닭을 이용권 없음과 다르게 말한다. */
export function isOutOfSeat(access: AuctionAmountAccess | null): boolean {
  return access?.kind === "withheld" && access.reason === "out-of-seat";
}

/**
 * 권한 경계다. 금액 경로는 결과가 `granted`인 공고에만 금액을 싣는다. 이용권이 먼저다. 이용권이 없는 계정에는 자리 안인지를 묻지도 말하지도 않는다.
 * 이용권이나 자리를 읽지 못하면 던지지 않고 모든 공고를 `withheld`로 닫는다(fail-closed). 장애가 공고 목록까지 503으로 만들지 않는다.
 */
export class CheckAuctionAmountAccess {
  constructor(
    private readonly passes: AccountPassReader,
    private readonly seats: NoticeSeatReader,
    private readonly clock: Clock,
  ) {}

  /**
   * 계정이 지금 이용권을 가졌는가다. 업체 조회(ADR 0099 결정 6)가 묻는다. 금액 경로와 달리 읽지 못하면 던진다 — 업체 조회는 닫아 둘 목록이
   * 따로 없어, 장애를 `이용권 없음`으로 보이지 않고 503으로 알린다.
   */
  holdsPass(workspaceId: bigint): Promise<boolean> {
    return this.passes.holdsActivePass({ workspaceId, at: this.clock.now() });
  }

  async forWorkspace(input: {
    readonly workspaceId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, AuctionAmountAccess>> {
    const ids = [...new Set(input.auctionAttemptIds)];
    if (ids.length === 0) return new Map();
    const all = (access: AuctionAmountAccess) => new Map(ids.map((id) => [id, access]));
    try {
      if (!await this.passes.holdsActivePass({ workspaceId: input.workspaceId, at: this.clock.now() })) {
        return all({ kind: "withheld", reason: "no-seat" });
      }
      const { seats, areaCodesByNotice } = await this.seats.readNotices({ workspaceId: input.workspaceId, auctionAttemptIds: ids });
      return new Map(ids.map((id) => [
        id,
        opensInSeats(areaCodesByNotice.get(id) ?? [], seats) ? { kind: "granted" } : { kind: "withheld", reason: "out-of-seat" },
      ]));
    } catch {
      return all({ kind: "withheld", reason: "unavailable" });
    }
  }
}
