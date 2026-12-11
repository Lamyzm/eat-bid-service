/**
 * @module 책임: 고객 응답이 다른 업체 이름을 실을 때 요청자에게 그 이름을 보일지(보임·정정 닫힘·이용권 없음)를 한 곳에서 판정한다(ADR 0099 결정 6·7, #681).
 *
 * 판정은 캐시 밖에서 한다. 명단·장부 캐시는 이름이 든 공유 사실을 그대로 담고, 응답 직전에 이 판정으로 비운다 — 닫힘이 같은 배포·같은
 * 요청부터 들고 캐시를 따로 무효화하지 않아도 된다. 응답 다섯이 규칙을 따로 가지면 한 화면에서 내린 이름이 다른 화면에 남는다.
 */
import type { Clock } from "@eatbid/domain";

import type { OperatorGrantReader } from "../../../platform/auth/operator-grant-reader";
import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { AccountPassReader } from "../../entitlement/application/account-pass-store";
import { ProcurementDependencyUnavailable } from "./failures";

/** 계약의 `FirmNameState`와 같은 세 말이다. */
export type FirmNameState = "shown" | "withheld" | "no-pass";

export interface FirmNameClosureReader {
  /** 주어진 업체 가운데 지금 닫힌 것이다. 업체마다 가장 나중에 쓴 기록이 `closed`이면 닫힘이다(되돌리기도 새 줄). */
  closedAmong(supplierPartyIds: readonly bigint[]): Promise<ReadonlySet<bigint>>;
}

export type FirmNameAudience =
  // 운영자는 닫힘·이용권과 상관없이 읽는다. 정정 요청을 처리하려면 닫힌 업체를 알아봐야 한다.
  | { readonly kind: "operator" }
  | { readonly kind: "customer"; readonly holdsPass: boolean; readonly ownParties: ReadonlySet<bigint> };

/**
 * 업체 하나의 공개 상태다. 순서가 규칙이다.
 * 1. 운영자와 자기 업체는 늘 보인다 — 자기 업체 이름은 남의 정보가 아니다.
 * 2. 정정 요청으로 닫힌 업체는 가린다.
 * 3. 이용권 없는 계정은 남의 업체 이름을 보지 않는다(ADR 0089 결정 1).
 * ID가 없는 이름(원천에 업체 참조가 없는 줄)은 가릴 대상을 정할 수 없어 그대로 둔다 — 이름도 원천에 없을 때만 생긴다.
 */
export function firmNameStateOf(
  audience: FirmNameAudience,
  closed: ReadonlySet<bigint>,
  supplierPartyId: bigint | null,
): FirmNameState {
  if (audience.kind === "operator" || supplierPartyId === null) return "shown";
  if (audience.ownParties.has(supplierPartyId)) return "shown";
  if (closed.has(supplierPartyId)) return "withheld";
  return audience.holdsPass ? "shown" : "no-pass";
}

/** 한 응답에 쓰는 판정이다. 응답 안 업체마다 `stateOf`를 묻는다. */
export interface FirmNameDisclosure {
  stateOf(supplierPartyId: bigint | null): FirmNameState;
}

/** 응답 하나에 쓰는 판정과, 요청이 `include=name-state`로 상태 칸을 물었는지다. */
export interface FirmNameView {
  readonly disclosure: FirmNameDisclosure;
  readonly includeState: boolean;
}

/**
 * 판정을 만들 때 묻지 않은 업체는 닫힘을 읽지 않았으므로 "보임"으로 답하면 닫은 이름이 샌다. presenter가 실을 업체를 빠뜨린 결함은
 * 이름을 내보내지 않고 500으로 드러낸다.
 */
function guarded(asked: ReadonlySet<bigint>, supplierPartyId: bigint | null, decide: () => FirmNameState): FirmNameState {
  if (supplierPartyId !== null && !asked.has(supplierPartyId)) {
    throw new Error(`Firm name disclosure was not decided for supplier party ${supplierPartyId}`);
  }
  return decide();
}

export class DecideFirmNameDisclosure {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly grants: OperatorGrantReader,
    private readonly passes: AccountPassReader,
    private readonly businesses: RegisteredBusinessReader,
    private readonly closures: FirmNameClosureReader,
    private readonly clock: Clock,
  ) {}

  /**
   * 요청자와 응답에 실릴 업체 ID로 판정을 만든다. 어느 읽기든 실패하면 이름을 내보내는 쪽으로 넘어가지 않고 503으로 닫는다
   * (`ProcurementDependencyUnavailable`) — "이용권 없음"으로 비우면 이용권 있는 고객에게 거짓 상태를 보이고, 판정 없이 실으면 닫은
   * 이름이 나간다.
   */
  async forPrincipal(principal: ResolvedPrincipal, supplierPartyIds: readonly bigint[]): Promise<FirmNameDisclosure> {
    const asked = new Set(supplierPartyIds);
    // 실을 업체가 없으면(낙찰 업체를 묻지 않은 장부 등) 권한·이용권을 읽을 까닭이 없다.
    if (asked.size === 0) return { stateOf: (supplierPartyId) => guarded(asked, supplierPartyId, () => "shown") };
    let audience: FirmNameAudience;
    let closed: ReadonlySet<bigint> = new Set<bigint>();
    try {
      if (await this.grants.hasActiveGrant(principal.principalId)) {
        audience = { kind: "operator" };
      } else {
        const workspaceId = principal.workspace.workspaceId;
        const holdsPass = await this.passes.holdsActivePass({ workspaceId, at: this.clock.now() });
        closed = await this.closures.closedAmong([...asked]);
        // 자기 업체 목록은 가릴 업체가 있을 때만 필요하다 — 이용권 있고 닫힌 업체가 없는 흔한 요청은 등록 사업장을 읽지 않는다.
        const ownParties = !holdsPass || closed.size > 0 ? await this.ownPartiesOf(workspaceId) : new Set<bigint>();
        audience = { kind: "customer", holdsPass, ownParties };
      }
    } catch (error) {
      throw new ProcurementDependencyUnavailable(error);
    }
    return { stateOf: (supplierPartyId) => guarded(asked, supplierPartyId, () => firmNameStateOf(audience, closed, supplierPartyId)) };
  }

  private async ownPartiesOf(workspaceId: bigint): Promise<ReadonlySet<bigint>> {
    const registered = await this.snapshot.run((handle) => this.businesses.list(handle, workspaceId));
    return new Set(registered.flatMap((business) => business.supplier.kind === "linked" ? [business.supplier.supplierPartyId] : []));
  }
}
