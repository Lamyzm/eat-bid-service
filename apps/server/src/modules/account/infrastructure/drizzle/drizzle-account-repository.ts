/**
 * @module 책임: 계정 port를 identity 질의와 등록 사업자 질의 두 묶음에 연결하는 adapter 경계만 소유한다.
 *
 * 두 묶음을 나눈 이유는 함께 바뀌는 이유가 다르기 때문이다. 하나는 인증 주체와 워크스페이스 초기화의
 * 경쟁 조건을, 다른 하나는 등록 사업자의 소유·상한·원본 대조를 지킨다.
 */
import type { Temporal } from "@eatbid/domain";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import type {
  AccountRepository,
  ChangeLocationInput,
  ChangeLocationResult,
  InitializeAccountInput,
  MarketingConsentRecord,
  RegisterBusinessInput,
  RegisterBusinessResult,
  RegisteredBusinessRecord,
  RevokeBusinessInput,
  RevokeBusinessResult,
} from "../../application/account-repository";
import { initializeAccount, readPrincipal } from "./account-identity-queries";
import {
  changeLocation,
  readBusinesses,
  registerBusiness,
  readSupplierLabels,
  revokeBusiness,
} from "./registered-business-queries";
import type { AccountDatabase } from "./account-sql";
import { markWelcomed, readMarketingConsent, readWelcomedAt, recordMarketingConsent } from "./signup-consent-queries";

export type { AccountDatabase } from "./account-sql";
export { isUniqueViolation } from "./account-sql";

export class DrizzleAccountRepository implements AccountRepository {
  constructor(private readonly database: AccountDatabase) {}

  findPrincipalBySubject(subject: string): Promise<ResolvedPrincipal | null> {
    return readPrincipal(this.database, subject);
  }

  initializeAccount(input: InitializeAccountInput): Promise<ResolvedPrincipal> {
    return initializeAccount(this.database, input);
  }

  listBusinesses(workspaceId: bigint): Promise<readonly RegisteredBusinessRecord[]> {
    return readBusinesses(this.database, workspaceId);
  }

  revokeBusiness(input: RevokeBusinessInput): Promise<RevokeBusinessResult> {
    return revokeBusiness(this.database, input);
  }

  findSupplierLabels(supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string>> {
    return readSupplierLabels(this.database, supplierPartyIds);
  }

  registerBusiness(input: RegisterBusinessInput): Promise<RegisterBusinessResult> {
    return registerBusiness(this.database, input);
  }

  changeLocation(input: ChangeLocationInput): Promise<ChangeLocationResult> {
    return changeLocation(this.database, input);
  }

  readMarketingConsent(principalId: bigint): Promise<MarketingConsentRecord> {
    return readMarketingConsent(this.database, principalId);
  }

  recordMarketingConsent(input: { readonly principalId: bigint; readonly granted: boolean }): Promise<MarketingConsentRecord> {
    return recordMarketingConsent(this.database, input);
  }

  readWelcomedAt(principalId: bigint): Promise<Temporal.Instant | null> {
    return readWelcomedAt(this.database, principalId);
  }

  markWelcomed(principalId: bigint): Promise<void> {
    return markWelcomed(this.database, principalId);
  }
}
