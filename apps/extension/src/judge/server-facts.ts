/**
 * @module 책임: 우리 Server가 돌려준 HTTP 결과(상태 번호와 본문)를 공개 계약 schema로 확인해 패널이 쓸 사실(로그인 상태, 맞춘 등록
 * 사업장, 공고 값, 이용권 기간, 공고 기록, 오늘 넣을 공고, 실패의 참조 번호)로 바꾸는 순수 규칙을 소유한다. 요청을 보내는 일은 background가, 무엇을 보일지는 panel-view가 한다.
 */
import { extensionV1Operations } from '@eatbid/contracts/api/v1/extension';
import {
  businessBidValueV1ResponseSchema,
  meV1Operations,
  myPanelNoticeV1ResponseSchema,
  myPanelTodayV1Operations,
  myReadinessV1Operations,
  type BusinessBidValueV1Response,
  type MyPanelNoticeV1Response,
  type MyPanelTodayV1Response,
  type MyReadinessV1Response,
} from '@eatbid/contracts/api/v1/me';
import { problemDetailsSchema } from '@eatbid/contracts/api';
import { sessionV1Operations } from '@eatbid/contracts/api/v1/session';

/**
 * background가 넘기는 응답 한 벌이다. 네트워크 자체가 실패했으면 `status`가 0이다. 본문은 계약 schema로 확인하기 전까지 믿지 않는다 —
 * 판이 다른 Server와 섞인 배포 중에도 모르는 모양을 값으로 보이지 않기 위해서다.
 */
export interface ServerResult {
  readonly status: number;
  readonly body: unknown;
}

/**
 * 실패 한 번이다. 서버가 Problem 본문을 보냈으면 그 `requestId`를 참조 번호로 들고 있다 — 사장님이 전화로 불러 주면 운영자가 서버 로그에서
 * 같은 요청을 찾는다. 끊김·시간 초과처럼 서버에 닿지 않은 실패는 찾을 기록이 없어 번호를 만들지 않는다.
 */
export interface Unavailable {
  readonly kind: 'unavailable';
  readonly referenceId: string | null;
}

export function unavailable(result: ServerResult | null): Unavailable {
  const parsed = result === null ? null : problemDetailsSchema.safeParse(result.body);
  return { kind: 'unavailable', referenceId: parsed?.success === true ? parsed.data.requestId : null };
}

/** 서버가 이 확장 버전을 아직 받는지다(#488). */
export type CompatibilityFact = { readonly kind: 'supported' } | { readonly kind: 'update-required' };

const compatibilitySchema = extensionV1Operations.getExtensionCompatibility.successResponses[200].schema;

/**
 * 서버가 분명히 `update-required`라고 답한 때만 막는다. 답이 없거나(끊김, 판정 operation이 아직 없는 옛 서버의 404) 모양이 다르면
 * 막지 않는다 — 서버가 아플 때 확장까지 잠그면 장애가 둘이 되고, 그런 때는 뒤따르는 세션 요청이 이미 실패로 보인다.
 */
export function compatibilityFact(result: ServerResult): CompatibilityFact {
  if (result.status !== 200) return { kind: 'supported' };
  const parsed = compatibilitySchema.safeParse(result.body);
  return parsed.success && parsed.data.verdict === 'update-required' ? { kind: 'update-required' } : { kind: 'supported' };
}

/** 로그인한 사이트 계정이다. 설정 칸에 보일 이름은 서버가 가린 이메일이거나 이름이다. */
export type SessionFact =
  | { readonly kind: 'signed-out' }
  /** Google 로그인은 했지만 사이트 첫 설정(워크스페이스)이 아직이다. 등록 사업장이 없으니 값도 없다. */
  | { readonly kind: 'needs-setup'; readonly account: string | null }
  | { readonly kind: 'signed-in'; readonly account: string | null }
  | Unavailable;

const sessionSchema = sessionV1Operations.getCurrentSession.successResponses[200].schema;
const businessesSchema = meV1Operations.listMyBusinesses.successResponses[200].schema;

function accountLabel(account: { readonly displayName: string | null; readonly maskedEmail: string | null }): string | null {
  return account.maskedEmail ?? account.displayName;
}

export function sessionFact(result: ServerResult): SessionFact {
  if (result.status === 401) return { kind: 'signed-out' };
  if (result.status !== 200) return unavailable(result);
  const parsed = sessionSchema.safeParse(result.body);
  if (!parsed.success) return unavailable(null);
  const session = parsed.data;
  if (session.state === 'unauthenticated') return { kind: 'signed-out' };
  if (session.state === 'uninitialized') return { kind: 'needs-setup', account: accountLabel(session.account) };
  return { kind: 'signed-in', account: accountLabel(session.account) };
}

/** 이 계정에 등록한 사업장 하나다. 사업자번호는 싣지 않는다. */
export interface AccountBusiness {
  readonly businessId: string;
  readonly label: string | null;
}

/** eaT 로그인 업체를 등록 사업장 목록과 맞춘 결과다. `businesses`는 계정의 사업장 전부이고 등록 순서다. */
export type BusinessMatch =
  | { readonly kind: 'matched'; readonly businessId: string; readonly label: string | null; readonly businesses: readonly AccountBusiness[] }
  | { readonly kind: 'unregistered' }
  | { readonly kind: 'signed-out' }
  | { readonly kind: 'forbidden' }
  | Unavailable;

/**
 * 맞추기는 사업자번호 열 자리가 정확히 같은 등록 하나다. 이름으로 맞추지 않는다(AGENTS 2). 맞춘 뒤 값 요청에는 우리 숫자 id만 싣는다 —
 * 사업자번호는 이 함수 밖으로 나가지 않는다.
 */
export function matchBusiness(result: ServerResult, businessNumber: string): BusinessMatch {
  if (result.status === 401) return { kind: 'signed-out' };
  if (result.status === 403) return { kind: 'forbidden' };
  if (result.status !== 200) return unavailable(result);
  const parsed = businessesSchema.safeParse(result.body);
  if (!parsed.success) return unavailable(null);
  const found = parsed.data.businesses.find((business) => business.businessNumber === businessNumber);
  return found === undefined
    ? { kind: 'unregistered' }
    : {
      kind: 'matched',
      businessId: found.businessId,
      label: found.supplierLabel ?? null,
      businesses: parsed.data.businesses.map((business) => ({ businessId: business.businessId, label: business.supplierLabel ?? null })),
    };
}

export type BidValueFact =
  | { readonly kind: 'answered'; readonly response: BusinessBidValueV1Response }
  | { readonly kind: 'signed-out' }
  /** 운영자가 아닌 계정이다. 값은 지금 운영자에게만 열려 있다(ADR 0062, PDR-0008). */
  | { readonly kind: 'forbidden' }
  | Unavailable;

export function bidValueFact(result: ServerResult): BidValueFact {
  if (result.status === 401) return { kind: 'signed-out' };
  if (result.status === 403) return { kind: 'forbidden' };
  // 404는 등록 회수와 Server에 경로가 아직 없는 옛 판을 본문으로 가를 수 없다(둘 다 NOT_FOUND). 등록 안 됨으로 읽으면 등록한
  // 사용자에게 다시 등록하라고 하게 되므로 실패로 둔다. 다시 불러오기가 등록 목록부터 다시 읽어 회수면 등록 안 됨이 보인다.
  if (result.status !== 200) return unavailable(result);
  const parsed = businessBidValueV1ResponseSchema.safeParse(result.body);
  return parsed.success ? { kind: 'answered', response: parsed.data } : unavailable(null);
}

/** 계정 이용권의 기간이다. 모르면(옛 서버, 실패) 값 없음은 받은 적 없음으로, 곧 끝남 칩은 그리지 않는 쪽으로 읽는다. */
export type PassFact = MyReadinessV1Response['pass'] | { readonly state: 'unknown' };

const readinessSchema = myReadinessV1Operations.getMyReadiness.successResponses[200].schema;

/**
 * 이용권 기간은 값 판정을 바꾸지 않는다 — 값을 낼지는 값 응답이 정하고, 이 사실은 `이용권 없음`과 `이용권 만료`를 가르고 만료 7일 안 칩을
 * 붙이는 데만 쓴다. 그래서 실패해도 패널을 실패로 그리지 않고 모름으로 둔다.
 */
export function passFact(result: ServerResult): PassFact {
  if (result.status !== 200) return { state: 'unknown' };
  const parsed = readinessSchema.safeParse(result.body);
  return parsed.success ? parsed.data.pass : { state: 'unknown' };
}

/** 지금 보는 공고의 지난 낙찰과 개찰 결과다(#1389). */
export type PanelNoticeFact =
  | { readonly kind: 'answered'; readonly response: MyPanelNoticeV1Response }
  /** 이 주소가 없는 옛 서버다. 다시 물어도 같은 답이다. */
  | { readonly kind: 'unsupported' }
  | { readonly kind: 'unavailable'; readonly referenceId: string | null };

/**
 * 이 기록은 열린 공고의 값과 넣기를 막지 않는다. 옛 서버(404)와 실패를 가르는 까닭은 마감된 공고다 — 그 공고의 몸은 이 기록뿐이라, 못 읽은 것을
 * `아직 계산 전`이라고 말하지 않고 다시 부르게 한다. 로그인과 권한은 바로 앞의 값 요청이 이미 가른다.
 */
export function panelNoticeFact(result: ServerResult): PanelNoticeFact {
  if (result.status === 404) return { kind: 'unsupported' };
  if (result.status !== 200) return unavailable(result);
  const parsed = myPanelNoticeV1ResponseSchema.safeParse(result.body);
  return parsed.success ? { kind: 'answered', response: parsed.data } : unavailable(null);
}

/** 계정의 사업장 전부로 센 오늘 넣을 공고다(#1556). */
export type PanelTodayFact =
  | { readonly kind: 'answered'; readonly response: MyPanelTodayV1Response }
  /** 이 주소가 없는 옛 서버다. */
  | { readonly kind: 'unsupported' }
  | Unavailable;

const todaySchema = myPanelTodayV1Operations.listMyPanelTodayNotices.successResponses[200].schema;

export function panelTodayFact(result: ServerResult): PanelTodayFact {
  if (result.status === 404) return { kind: 'unsupported' };
  if (result.status !== 200) return unavailable(result);
  const parsed = todaySchema.safeParse(result.body);
  return parsed.success ? { kind: 'answered', response: parsed.data } : unavailable(null);
}
