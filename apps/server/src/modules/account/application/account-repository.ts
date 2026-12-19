/**
 * @module 책임: 계정 초기화와 등록 사업자·위치 저장의 application port와 그 결과 record를 정의한다.
 *
 * record는 DB row도 HTTP DTO도 아니다. 특히 `supplierPartyId`는 저장된 열이 아니라 읽는 시점에 원본
 * 사업자번호와 정확 대조해 얻은 값이며, 그래서 나중에 원본이 그 사업자를 처음 관측하면 같은 등록이
 * 저절로 연결된다(ADR 0032 §7).
 */
import type { Temporal } from "@eatbid/domain";
import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";

export interface RegisteredBusinessLocationRecord {
  readonly addressText: string;
  readonly updatedAt: Temporal.Instant;
}

/**
 * 읽는 시점의 원본 대조 결과다. 미관측은 실패가 아니라 구분되는 상태이고, 한 번호가 서로 다른 party 둘을
 * 가리키는 증거 불일치도 저장소 장애가 아니라 원본이 말해 주지 않는 사실이다. 셋을 `null` 하나로 합치면
 * 화면이 자료 없음과 판정 불가를 같은 문장으로 말한다(ADR 0032 §7, ADR 0033 §1).
 */
export type RegisteredSupplierEvidence =
  | { readonly kind: "linked"; readonly supplierPartyId: bigint }
  | { readonly kind: "unobserved" }
  | { readonly kind: "evidence-conflict" };

export interface RegisteredBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly registeredAt: Temporal.Instant;
  readonly supplier: RegisteredSupplierEvidence;
  readonly location: RegisteredBusinessLocationRecord | null;
}

export type RegisterBusinessResult =
  | { readonly kind: "registered"; readonly business: RegisteredBusinessRecord }
  | { readonly kind: "already-registered" }
  /** 활성 등록이 계약 상한에 도달했다. 넘겨 저장하면 그 다음 목록 조회가 응답 검증에서 깨진다. */
  | { readonly kind: "limit-reached" };

/**
 * 존재하지 않는 등록과 남의 워크스페이스 등록을 같은 값으로 합치지 않는다. 화면이 "권한 없음"과
 * "없는 자원"을 구분하지 못하면 사용자가 계정을 잘못 고른 상황을 안내할 수 없다. 여기서 보호하는 자원의
 * 존재 자체는 비밀이 아니고, 403 응답 본문에도 대상이 무엇인지 적지 않는다(ADR 0032 §6).
 */
export type ChangeLocationResult =
  | { readonly kind: "changed"; readonly business: RegisteredBusinessRecord }
  | { readonly kind: "forbidden" }
  | { readonly kind: "not-found" };

export interface RevokeBusinessInput {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  // 뺀 사람이다. 고객이 스스로 뺐는지 운영자가 뺐는지를 이력에서 가른다(ADR 0094 결정 4).
  readonly actorPrincipalId: bigint;
}

export type RevokeBusinessResult =
  | { readonly kind: "revoked"; readonly revokedAt: Temporal.Instant }
  | { readonly kind: "forbidden" }
  | { readonly kind: "not-found" };

/**
 * 가입 때 받은 동의다. 약관 판은 시행일(KST 달력일 `YYYY-MM-DD`)로 가리고, 수신 동의는 따로 켠 선택 칸이다(PDR-0025 결정 4·7).
 * 개인정보 처리방침은 동의가 아니라 확인이라 여기 없다.
 */
export interface SignupConsentRecord {
  readonly termsEffectiveDate: string;
  readonly marketingConsent: boolean;
}

export interface InitializeAccountInput {
  readonly subject: string;
  /** 조직 이름을 묻지 않기 위해 서버가 정한 초기 이름이다. 이름 변경은 owner의 나중 선택이다. */
  readonly workspaceName: string;
  /**
   * principal을 이 호출이 새로 만들 때만 계정과 같은 transaction에 남긴다. 이미 있는 계정에는 쓰지 않는다 — 다시 부르는 일은 복구
   * 경로이고, 지금 고객에게 다시 동의를 받는 길은 약관 개정(#680) 때 정한다.
   */
  readonly consent?: SignupConsentRecord | null;
}

/** 광고성 정보 수신 동의의 지금 상태다. 기록이 없으면 받지 않는 중이고 `changedAt`은 null이다. */
export interface MarketingConsentRecord {
  readonly granted: boolean;
  readonly changedAt: Temporal.Instant | null;
}

export interface RegisterBusinessInput {
  readonly workspaceId: bigint;
  readonly principalId: bigint;
  readonly businessNumber: string;
}

export interface ChangeLocationInput {
  readonly workspaceId: bigint;
  readonly principalId: bigint;
  readonly registeredBusinessId: bigint;
  /** `null`은 위치 미설정으로 되돌린다는 뜻이다. 빈 문자열을 저장하지 않는다. */
  readonly addressText: string | null;
}

export interface AccountRepository {
  findPrincipalBySubject(subject: string): Promise<ResolvedPrincipal | null>;
  /** 여러 번 불러도 같은 관계를 돌려주고, 경쟁에서 진 시도는 주인 없는 행을 남기지 않는다. */
  initializeAccount(input: InitializeAccountInput): Promise<ResolvedPrincipal>;
  listBusinesses(workspaceId: bigint): Promise<readonly RegisteredBusinessRecord[]>;
  /**
   * 업체(party)마다 원본 개찰 명단에서 가장 최근에 관측된 이름이다. 이름은 투찰마다 관측되는 값이라(ADR 0063) 저장된
   * 상호가 아니다. 이름이 한 번도 관측되지 않은 업체는 결과에 없다.
   */
  findSupplierLabels(supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string>>;
  registerBusiness(input: RegisterBusinessInput): Promise<RegisterBusinessResult>;
  changeLocation(input: ChangeLocationInput): Promise<ChangeLocationResult>;
  /**
   * 활성 등록을 회수한다. 행을 지우지 않고 회수 시각을 남긴다 — 무엇을 언제 뺐는지가 남고, 활성 등록에만 걸린 유일성
   * 덕분에 같은 번호를 다시 등록할 수 있다. 이미 회수됐거나 없는 등록은 `not-found`다.
   */
  revokeBusiness(input: RevokeBusinessInput): Promise<RevokeBusinessResult>;
  readMarketingConsent(principalId: bigint): Promise<MarketingConsentRecord>;
  /** 지금 상태와 다를 때만 켠 줄·끈 줄을 하나 더한다. 같은 값을 다시 보내면 기록이 늘지 않는다. */
  recordMarketingConsent(input: { readonly principalId: bigint; readonly granted: boolean }): Promise<MarketingConsentRecord>;
  readWelcomedAt(principalId: bigint): Promise<Temporal.Instant | null>;
  /** 처음 본 시각만 남는다. 이미 남았으면 바꾸지 않는다. */
  markWelcomed(principalId: bigint): Promise<void>;
}

export class AccountDependencyUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Account repository is unavailable", { cause });
    this.name = "AccountDependencyUnavailable";
  }
}

/**
 * 사용자가 동의한 약관 판이 지금 시행 중인 판이 아니다. 옛 판의 동의를 지금 판으로 적으면 사용자가 읽지 않은 약관에 동의한 기록이
 * 되므로 받지 않고, 화면이 새 판을 다시 읽게 한다.
 */
export class TermsVersionStale extends Error {
  readonly code = "CONFLICT" as const;

  constructor() {
    super("Consented terms effective date is not the current one");
    this.name = "TermsVersionStale";
  }
}

export class RegisteredBusinessNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Registered business was not found in this workspace");
    this.name = "RegisteredBusinessNotFound";
  }
}

/**
 * 워크스페이스를 바꾸는 일은 `owner`만 한다(ADR 0032 §3). 화면에서 버튼만 감추면 권한이 있는 척하는
 * 클라이언트가 그대로 통과하므로 판정은 여기 한 곳에서 한다.
 */
export class WorkspaceRoleForbidden extends Error {
  readonly code = "FORBIDDEN" as const;

  constructor() {
    super("Workspace owner role is required for this command");
    this.name = "WorkspaceRoleForbidden";
  }
}

export class RegisteredBusinessForbidden extends Error {
  readonly code = "FORBIDDEN" as const;

  constructor() {
    super("Registered business belongs to another workspace");
    this.name = "RegisteredBusinessForbidden";
  }
}

export class RegisteredBusinessConflict extends Error {
  readonly code = "CONFLICT" as const;

  constructor() {
    super("This workspace already registered the business number");
    this.name = "RegisteredBusinessConflict";
  }
}
