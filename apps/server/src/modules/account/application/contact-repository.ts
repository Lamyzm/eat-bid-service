/**
 * @module 책임: 운영자 연락처·입금 계좌 한 줄과 계정마다 남긴 고객 전화번호의 조회·교체 port와 그 record, 예상 실패를 정의한다
 * (ADR 0089 결정 7, #401).
 *
 * 관심 지역·등록 사업자 port와 나눈 이유는 함께 바뀌는 이유가 다르기 때문이다. 이쪽은 운영자와 고객이 서로 연락하는 길의 모양이
 * 바뀔 때 바뀐다.
 */
import type { Temporal } from "@eatbid/domain";

export interface BankAccountRecord {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export interface OperatorContactRecord {
  readonly phoneNumber: string | null;
  readonly bankAccount: BankAccountRecord | null;
}

/** 줄이 아직 없으면 `updatedAt`·`updatedByPrincipalId`가 null이고 두 칸도 null이다 — 운영자가 아직 넣지 않았다. */
export interface OperatorContactSettingRecord {
  readonly contact: OperatorContactRecord;
  readonly updatedAt: Temporal.Instant | null;
  readonly updatedByPrincipalId: bigint | null;
}

export interface ReplaceOperatorContactInput {
  readonly contact: OperatorContactRecord;
  readonly actorPrincipalId: bigint;
}

/** 고객이 남긴 연락처다. 번호가 없으면 이름도 없다. 이름을 받기 전에 만든 계정은 번호만 있다(ADR 0144). */
export interface CustomerContactRecord {
  readonly phoneNumber: string | null;
  readonly contactName: string | null;
}

export interface ReplaceWorkspaceContactPhoneInput {
  readonly workspaceId: bigint;
  /** null이면 줄을 지운다. */
  readonly phoneNumber: string | null;
  readonly actorPrincipalId: bigint;
}

export interface ContactRepository {
  readOperatorContact(): Promise<OperatorContactSettingRecord>;
  replaceOperatorContact(input: ReplaceOperatorContactInput): Promise<OperatorContactSettingRecord>;
  readWorkspaceContactPhone(workspaceId: bigint): Promise<string | null>;
  /**
   * 운영자가 고객 한 명의 연락받을 번호와 이름을 읽는다(#682). 고객이 없으면 `null`, 고객은 있는데 번호를 남기지 않았으면 `phoneNumber: null`이다 —
   * 둘을 가르지 않으면 없는 고객 주소가 404가 아니라 "번호 없음"으로 보인다.
   */
  readCustomerContact(workspaceId: bigint): Promise<CustomerContactRecord | null>;
  replaceWorkspaceContactPhone(input: ReplaceWorkspaceContactPhoneInput): Promise<string | null>;
}

export class ContactDependencyUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Contact repository is unavailable", { cause });
    this.name = "ContactDependencyUnavailable";
  }
}
