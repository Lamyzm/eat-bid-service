/**
 * @module 책임: 운영자 연락처·입금 계좌 설정의 조회·교체, 고객이 읽는 운영자 연락처, 내 계정 전화번호의 조회·교체 use case를 소유한다
 * (ADR 0089 결정 7, #401), 운영자가 고객이 남긴 연락받을 번호와 이름을 읽는 use case(#682·#1090)를 소유한다.
 *
 * 운영자 쓰기의 인가는 controller의 `OperatorGuard`가 진다. 고객 경로는 자기 워크스페이스만 보고, 전화번호를 바꾸는 일은 owner만 한다.
 * 고객 응답에는 바꾼 운영자 번호를 싣지 않는다 — 그 판단은 presenter가 아니라 여기서 record를 좁혀 둔다.
 */
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { WorkspaceRoleForbidden } from "./account-repository";
import { OperatorCustomerNotFound } from "./browse-operator-customers";
import {
  ContactDependencyUnavailable,
  type ContactRepository,
  type CustomerContactRecord,
  type OperatorContactRecord,
  type OperatorContactSettingRecord,
} from "./contact-repository";

function attempt<A>(work: () => Promise<A>): Effect.Effect<A, ContactDependencyUnavailable> {
  return Effect.tryPromise({ try: work, catch: (cause) => new ContactDependencyUnavailable(cause) });
}

export class GetOperatorContactSetting {
  constructor(private readonly repository: ContactRepository) {}

  execute(): Effect.Effect<OperatorContactSettingRecord, ContactDependencyUnavailable> {
    return attempt(() => this.repository.readOperatorContact());
  }
}

export class ReplaceOperatorContactSetting {
  constructor(private readonly repository: ContactRepository) {}

  /** 행위자는 guard가 해소한 운영자다. 요청 본문으로 받지 않는다. */
  execute(input: {
    readonly principal: ResolvedPrincipal;
    readonly contact: OperatorContactRecord;
  }): Effect.Effect<OperatorContactSettingRecord, ContactDependencyUnavailable> {
    return attempt(() => this.repository.replaceOperatorContact({
      contact: input.contact,
      actorPrincipalId: input.principal.principalId,
    }));
  }
}

/** 이용권이 없는 고객도 읽는다. 입금 확인 전 상태에서 계좌와 연락처가 필요하기 때문이다(ADR 0089 결정 7). */
export class GetMyOperatorContact {
  constructor(private readonly repository: ContactRepository) {}

  execute(): Effect.Effect<OperatorContactRecord, ContactDependencyUnavailable> {
    return attempt(async () => (await this.repository.readOperatorContact()).contact);
  }
}

export class GetMyContactPhone {
  constructor(private readonly repository: ContactRepository) {}

  execute(principal: ResolvedPrincipal): Effect.Effect<string | null, ContactDependencyUnavailable> {
    return attempt(() => this.repository.readWorkspaceContactPhone(principal.workspace.workspaceId));
  }
}

/**
 * 운영자가 자리 확인·입금 안내·이용권 발급을 전화로 알릴 번호다(PDR-0017 결정 5·9). 고객의 번호라 운영자만 읽는다 — 인가는 controller의
 * `OperatorGuard`가 진다. 없는 고객은 "번호 없음"이 아니라 없는 고객으로 낸다.
 */
export class GetOperatorCustomerContact {
  constructor(private readonly repository: ContactRepository) {}

  execute(workspaceId: bigint): Effect.Effect<CustomerContactRecord, ContactDependencyUnavailable | OperatorCustomerNotFound> {
    return attempt(() => this.repository.readCustomerContact(workspaceId)).pipe(
      Effect.flatMap((found) => (found === null ? Effect.fail(new OperatorCustomerNotFound()) : Effect.succeed(found))),
    );
  }
}

export class ReplaceMyContactPhone {
  constructor(private readonly repository: ContactRepository) {}

  /** 전화번호는 계정의 연락처라 워크스페이스 설정을 바꾸는 일과 같다. 관심 지역 교체처럼 owner만 한다(ADR 0032 §3·§5). */
  execute(input: {
    readonly principal: ResolvedPrincipal;
    readonly phoneNumber: string | null;
  }): Effect.Effect<string | null, ContactDependencyUnavailable | WorkspaceRoleForbidden> {
    if (input.principal.workspace.role !== "owner") return Effect.fail(new WorkspaceRoleForbidden());
    return attempt(() => this.repository.replaceWorkspaceContactPhone({
      workspaceId: input.principal.workspace.workspaceId,
      phoneNumber: input.phoneNumber,
      actorPrincipalId: input.principal.principalId,
    }));
  }
}
