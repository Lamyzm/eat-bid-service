/**
 * @module 책임: 운영자가 정정 요청을 처리해 업체 이름을 닫고 되돌리는 쓰기 port와 그 결과를 정의한다(ADR 0099 결정 7, #681).
 *
 * 읽기 판정(`FirmNameClosureReader`)과 port를 나눈 이유는 고객 응답 경로가 쓰기·잠금에 닿을 이유가 없어서다.
 */
import type { Temporal } from "@eatbid/domain";

export type FirmNameClosureChange =
  | {
    readonly kind: "closed";
    readonly supplierPartyId: bigint;
    /** 본인 확인 방법이다. 등록증 사본 자체는 받지도 남기지도 않는다. */
    readonly verification: "business_registration_number";
    readonly reason: string;
    readonly actorPrincipalId: bigint;
    readonly occurredAt: Temporal.Instant;
  }
  | {
    readonly kind: "reopened";
    readonly supplierPartyId: bigint;
    readonly reason: string;
    readonly actorPrincipalId: bigint;
    readonly occurredAt: Temporal.Instant;
  };

/** `unchanged`는 이미 그 상태라 줄을 더하지 않았다는 뜻이다(같은 요청을 두 번 눌러도 기록은 한 번). */
export type FirmNameClosureRecordResult = { readonly kind: "recorded" | "unchanged" | "firm-not-found" };

export interface FirmNameClosureStore {
  record(change: FirmNameClosureChange): Promise<FirmNameClosureRecordResult>;
  isClosed(supplierPartyId: bigint): Promise<boolean>;
}
