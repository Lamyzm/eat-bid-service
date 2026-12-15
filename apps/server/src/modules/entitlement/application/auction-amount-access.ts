/**
 * @module 책임: 요청 계정이 값을 받는지를 계정 이용권 하나로 판정하는 use case와 그 판정 결과 어휘를 소유한다(ADR 0089 결정 1·3).
 * 금액을 내는 화면(넣을 공고·공고 상세·확장 패널)이 모두 이 한 곳으로 묻는다.
 *
 * 시장 자리·공고 배정은 판정에서 뺐다. 표는 남아 있고(중복 투찰이 실제로 생기면 다시 켤지 정할 자료), 이 판정은 그 표를 읽지도 쓰지도 않는다.
 */
import type { Clock } from "@eatbid/domain";

import type { AccountPassReader } from "./account-pass-store";

/**
 * 금액을 내지 않는 까닭이다. 값은 응답 계약의 enum과 같다 — 응답이 strict라 새 값을 더하면 배포된 web이 응답을 통째로 거부한다.
 * 그래서 이용권 판정의 "이 계정은 지금 이용권이 없다"를 옛 낱말 `no-seat`에 싣는다(자리가 계정 이용권으로 바뀌었을 뿐 "이 계정은 값을
 * 받지 않는다"는 뜻은 같다). 까닭을 가르는 새 어휘는 opt-in 이유 응답(#378)이 맡는다. `unavailable`은 판정이 실패한 것이다 — 모르는
 * 것을 받을 수 있다고 추측하지 않는다(AGENTS 3). 나머지 넷은 배정 판정이 쓰던 값이고 이 판정은 내지 않는다.
 */
export type AmountWithheldReason = "no-seat" | "other-workspace" | "no-item" | "closed" | "deadline-unknown" | "unavailable";

export type AuctionAmountAccess =
  | { readonly kind: "granted" }
  | { readonly kind: "withheld"; readonly reason: AmountWithheldReason };

/**
 * 권한 경계다. 금액 경로는 결과가 `granted`인 공고에만 금액을 싣는다. 판정은 "조회 시각이 그 계정 이용권 기간 안인가" 하나라 공고마다
 * 다르지 않다. 공고 목록을 받는 것은 호출자 모양을 바꾸지 않으려는 것이다. 이용권을 읽지 못하면 던지지 않고 모든 공고를 `withheld`로
 * 닫는다(fail-closed) — 장애가 공고 목록까지 503으로 만들지 않는다.
 */
export class CheckAuctionAmountAccess {
  constructor(
    private readonly passes: AccountPassReader,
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
    let access: AuctionAmountAccess;
    try {
      const holds = await this.passes.holdsActivePass({ workspaceId: input.workspaceId, at: this.clock.now() });
      access = holds ? { kind: "granted" } : { kind: "withheld", reason: "no-seat" };
    } catch {
      access = { kind: "withheld", reason: "unavailable" };
    }
    return new Map(ids.map((id) => [id, access]));
  }
}
