/**
 * @module 책임: 사이드 패널이 지금 보일 한 장(머리의 업체 이름, 몸의 상태 하나)을 eaT 읽기와 Server 사실에서 정하는 순서와,
 * 값을 사람이 읽는 글자로 바꾸는 표기 규칙을 소유한다(#318 확장 패널 B안).
 *
 * 순서가 곧 규칙이다: 서버가 이 확장 버전을 받는지 → eaT 화면인지 → eatbid 로그인 → eaT 로그인 → 등록 맞추기 → 공고번호 → 값 → 이용권 기간.
 * 앞 단계가 막히면 뒤 단계의 요청을 보내지 않는다 — 로그아웃 상태나 등록 안 된 업체로 값 요청이 나가지 않는다는 인수 기준이 이 순서에서 나온다.
 *
 * 몸의 종류는 상태 사전(`@eatbid/state-words`)의 표지 하나씩에 대응한다(#383). 글은 사전이 갖고, 여기서는 어느 표지에 어떤 사실을 끼울지만
 * 정한다 — 넣을 공고 화면과 패널이 같은 사실을 다른 말로 부르지 않게 한다.
 */
import type { BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';
import { canonicalDecimal, floorRate, Temporal, type FloorRate } from '@eatbid/domain';

import { attemptResult, displayRate, fillReady, serverWonDigits, type FillAttempt, type FillResult, type OurValue } from './amount-fill';
import type { EatBidAbility, EatPageReading, EatScreen } from './eat-page';
import { noticeFacts, type NoticeFacts } from './notice-facts';
import type { BidValueFact, BusinessMatch, CompatibilityFact, PassFact, SessionFact } from './server-facts';
import { formatPercent, formatWon } from './value-format';
import { panelModels, type PanelModels } from './value-models-view';

export { formatPercent, formatWon } from './value-format';
export type { PanelModelLine, PanelModels } from './value-models-view';

/**
 * 값이 안 뜨는 까닭이다. 어느 값을 낼지는 넣을 공고 화면과 같은 서버 판정이 정하고(#533), 패널은 그 칸의 까닭을 사전 표지 넷으로 옮긴다.
 * - 이용권이 없으면(`no-pass`) 이용권 기간으로 받은 적 없음(`value.pass-waiting`)과 끝남(`value.pass-ended`)을 가른다. 기간을 모르면
 *   받은 적 없음으로 둔다 — 만료일 없이 `이용권 만료`를 말할 수 없다.
 * - 기다리면 오는 값(`not-computed`)과 열린 공고에서 그 번호를 못 찾은 것은 `value.not-yet`, 이 공고에 내지 않는 값은 `value.not-offered`다.
 * 학교 이름·하한율은 공고 머리에 있을 때만 끼운다. 없으면 제목만 보인다.
 */
export type NoValueState =
  | { readonly code: 'value.pass-waiting' }
  | { readonly code: 'value.pass-ended'; readonly expiresOn: Temporal.PlainDate }
  | { readonly code: 'value.not-yet'; readonly schoolName: string | null }
  | { readonly code: 'value.not-offered'; readonly schoolName: string | null; readonly floorRate: FloorRate | null };

/**
 * 업데이트 단추를 누르기 전(`idle`), 스토어에서 받는 중(`fetching`), 스토어에 아직 새 버전이 없음(`not-yet`), 확인하지 못함(`failed`:
 * 크롬이 너무 잦은 확인을 막았거나 오류, 또는 받는 중이 마감을 넘김)이다. 둘을 가르는 까닭은 실패를 "새 버전이 없다"로 말하면 사실이
 * 아니어서다.
 */
export type UpdateProgress = 'idle' | 'fetching' | 'not-yet' | 'failed';

/**
 * 크롬 `requestUpdateCheck`의 답을 진행으로 바꾼다. `update_available`이면 받는 중이고 다 받으면 background가 다시 띄운다.
 * `no_update`만 스토어에 새 버전이 없다는 답이다. `throttled`·오류는 확인하지 못한 것이다. 어느 쪽이든 사용자가 할 일은 잠시 뒤 다시
 * 누르는 것 하나다.
 */
export function updateProgressOf(status: unknown): UpdateProgress {
  if (status === 'update_available') return 'fetching';
  return status === 'no_update' ? 'not-yet' : 'failed';
}

/** 시안(#281 B안, ⑩)의 상태다. 근거 줄은 고객 화면에 내지 않는다(state-words §3.1, 결정 H 고침). */
export type PanelBody =
  | { readonly kind: 'checking' }
  /**
   * 서버가 이 버전을 더 받지 않는다(#488). 다른 상태보다 먼저다 — 옛 확장의 값·관측이 화면과 서버에 닿지 않게 한다.
   * `progress`는 업데이트 단추를 누른 뒤의 진행이다. 새 버전을 다 받으면 확장이 다시 떠 이 화면이 사라진다.
   */
  | { readonly kind: 'update-required'; readonly progress: UpdateProgress }
  /** `eatbid.sign-in` */
  | { readonly kind: 'eatbid-sign-in' }
  /** `eatbid.setup` */
  | { readonly kind: 'eatbid-setup' }
  /** `eat.sign-in` */
  | { readonly kind: 'eat-sign-in' }
  /** `business.unregistered`. 사업자번호는 열 자리 숫자다. 사이트 등록 화면에 채워 넘긴다. */
  | { readonly kind: 'unregistered'; readonly businessNumber: string }
  /**
   * `eat.open-detail`. eaT가 아닌 화면(다른 사이트, 답하지 않는 탭)과 eaT 공고 목록처럼 상세가 아닌 화면이 같다 — 둘 다 사장님이 할 일은
   * eaT 공고 상세를 여는 것 하나라 표지를 둘로 나누지 않는다.
   */
  | { readonly kind: 'eat-open-detail' }
  | { readonly kind: 'no-value'; readonly state: NoValueState }
  /**
   * 1·7 값, 8·9 넣은 뒤. `percent`는 기초금액 대비 %(eaT 칸 옆 표시와 같은 버림), `won`은 넣을 금액이다(ADR 0074 % 주 표시).
   * `copy`는 복사할 원 단위 숫자다. `fill`은 금액 칸에 넣기 단추를 켤지다(ADR 0077). `result`는 사용자가 넣기를 누른 뒤에만 있다.
   */
  | {
    readonly kind: 'value';
    readonly percent: string;
    readonly won: string;
    readonly copy: string | null;
    /** 이 금액을 복사한 결과다. 누르지 않았거나 다른 금액을 복사했으면 null이다. */
    readonly copied: CopyAttempt['outcome'] | null;
    readonly fill: FillOrder | null;
    readonly result: FillResult | null;
    /** 이용권 만료일이 7일 안이면 그 날이다(`value.pass-ending` 칩). 값과 넣기 단추 아래에 붙는다. */
    readonly passEnding: Temporal.PlainDate | null;
    /**
     * 이 사업장의 이번 달 선정과 모델 목록이다(ADR 0124). 서버가 `include=value-models`를 모르거나(배포 사이) 재료를 읽지 못했으면 null이고,
     * 그때 패널은 값 판만 그린다 — 모르는 선정을 지어내지 않는다(AGENTS 3).
     */
    readonly models: PanelModels | null;
  }
  /** `eatbid.forbidden`. 이용권 상태와 합치지 않는다 — 합치면 이용권 있는 고객에게 이용권 글이 뜬다. */
  | { readonly kind: 'forbidden' }
  /** `block.read-failed`. 서버가 답한 실패면 그 요청 번호를 참조 번호로 보인다. */
  | { readonly kind: 'unavailable'; readonly referenceId: string | null };

/**
 * eaT가 그 화면에서 말한 것이다: 넣을 수 있는 화면인지(내공고현황에서 연 상세만 금액 칸이 있다)와 eaT의 넣을 수 있음 판정.
 * 패널은 아직 이것을 그리지 않는다 — 아홉 상태 시안에 이 문구가 없어 시안이 정해지면 그린다(#280).
 */
export interface EatBidPlace {
  readonly screen: EatScreen;
  readonly ability: EatBidAbility | null;
}

/** 금액 넣기 단추가 페이지에 보낼 것이다. 공고번호를 함께 보내 페이지 쪽이 다시 맞춘다(조건 5). */
export interface FillOrder {
  readonly bidNo: string;
  readonly amount: string;
}

export interface PanelView {
  readonly firmName: string | null;
  /** 오늘(한국 날짜)이다. 만료일을 `12-15`로 줄일지 연도까지 쓸지 정한다. */
  readonly today: Temporal.PlainDate;
  readonly eatSignedIn: boolean;
  readonly eatbidSignedIn: boolean;
  /** 설정 칸에 보일 사이트 계정이다. 로그인하지 않았으면 null이다. */
  readonly account: string | null;
  /** 공고 상세 화면이 아니면 null이다. */
  readonly bidPlace: EatBidPlace | null;
  readonly body: PanelBody;
  /**
   * 값 아래 확인표다(#967 B안). eaT 공고 상세를 읽었을 때만 있고, 새 버전이 필요하거나 아직 불러오는 중이면 두지 않는다 — 앞 공고의 표가
   * 남거나 반쯤 찬 표가 잠깐 보였다 바뀌지 않게 한다.
   */
  readonly notice: NoticeFacts | null;
}

/** 확인표를 두지 않는 몸이다. 불러오는 중은 값이 오면 표가 함께 그려지고, 공고 상세가 아닌 화면은 표에 끼울 공고가 없다. */
const NO_NOTICE: ReadonlySet<PanelBody['kind']> = new Set(['checking', 'update-required', 'eat-open-detail']);

/** 패널이 모은 사실이다. 아직 묻지 않았거나 앞 단계에서 멈춰 묻지 않을 것은 undefined다. */
export interface PanelFacts {
  /** 패널이 모으기를 시작할 때 먼저 묻는다. 아직 묻지 않았으면 막지 않는다. */
  readonly compatibility?: CompatibilityFact;
  readonly reading: EatPageReading | null;
  readonly session: SessionFact | undefined;
  readonly match?: BusinessMatch;
  readonly value?: BidValueFact;
  /** 사용자가 마지막으로 누른 금액 넣기다. 다른 공고로 옮기면 패널이 지운다. */
  readonly fillAttempt?: FillAttempt;
  readonly copyAttempt?: CopyAttempt;
  /** 업데이트 단추를 누른 뒤의 진행이다. 누르지 않았으면 없다. */
  readonly update?: UpdateProgress;
  /** 계정 이용권의 기간이다. 값을 받은 뒤 이용권 글이 필요할 때만 묻는다. */
  readonly pass?: PassFact;
  /** 불러오는 중이 상태 사전의 마감(`LOADING_GIVES_UP_AFTER`)을 넘겼다. 계속 도는 표지가 실패를 숨기지 않게 실패로 그린다. */
  readonly stalled?: boolean;
  readonly today: Temporal.PlainDate;
}

/** 사용자가 마지막으로 누른 복사 하나다. 실패하면 클립보드에 옛 값이 남아 있어 그대로 붙여 넣을 수 있으므로 성공과 갈라 보인다. */
export interface CopyAttempt {
  readonly text: string;
  readonly outcome: 'done' | 'failed';
}

/** 다음에 Server에 물을 것이다. 순서 규칙을 패널 코드가 다시 쓰지 않게 판단이 정한다. */
export type NextRequest =
  | { readonly kind: 'session' }
  | { readonly kind: 'businesses'; readonly businessNumber: string }
  | { readonly kind: 'bid-value'; readonly businessId: string; readonly bidNo: string }
  | { readonly kind: 'pass' }
  | { readonly kind: 'none' };

export function nextRequest(facts: PanelFacts): NextRequest {
  if (facts.compatibility?.kind === 'update-required') return { kind: 'none' };
  if (facts.session === undefined) return { kind: 'session' };
  if (facts.session.kind !== 'signed-in') return { kind: 'none' };
  const businessNumber = facts.reading?.firm?.businessNumber ?? null;
  if (businessNumber === null) return { kind: 'none' };
  if (facts.match === undefined) return { kind: 'businesses', businessNumber };
  const bidNo = facts.reading?.bidNo ?? null;
  if (facts.match.kind !== 'matched' || bidNo === null) return { kind: 'none' };
  if (facts.value === undefined) return { kind: 'bid-value', businessId: facts.match.businessId, bidNo };
  if (facts.pass === undefined && needsPass(facts.value)) return { kind: 'pass' };
  return { kind: 'none' };
}

/** 이용권 기간은 이용권 없음을 둘로 가르거나 값 아래 만료 칩을 붙일 때만 쓴다. 다른 까닭이면 묻지 않는다. */
function needsPass(value: BidValueFact): boolean {
  if (value.kind !== 'answered' || value.response.state !== 'valued') return false;
  return value.response.value.state === 'no-pass' || value.response.value.state === 'value';
}

export function panelView(facts: PanelFacts): PanelView {
  const firm = facts.reading?.firm ?? null;
  const matchedLabel = facts.match?.kind === 'matched' ? facts.match.label : null;
  const session = facts.session;
  const account = session?.kind === 'signed-in' || session?.kind === 'needs-setup' ? session.account : null;
  const screen = facts.reading?.screen ?? null;
  const base = {
    firmName: firm === null ? null : firm.name ?? matchedLabel,
    today: facts.today,
    eatSignedIn: firm !== null,
    eatbidSignedIn: session?.kind === 'signed-in' || session?.kind === 'needs-setup',
    account,
    bidPlace: screen === null ? null : { screen, ability: facts.reading?.ability ?? null },
  };
  const bodyNow = bodyOf(facts);
  const body: PanelBody = bodyNow.kind === 'checking' && facts.stalled === true ? { kind: 'unavailable', referenceId: null } : bodyNow;
  const response = facts.value?.kind === 'answered' ? facts.value.response : null;
  return { ...base, body, notice: NO_NOTICE.has(body.kind) ? null : noticeFacts(facts.reading, response, facts.today) };
}

function bodyOf(facts: PanelFacts): PanelBody {
  const { session, reading, match, value } = facts;
  if (facts.compatibility?.kind === 'update-required') return { kind: 'update-required', progress: facts.update ?? 'idle' };
  // eaT 탭이 아니면(다른 사이트, 답하지 않는 탭) 로그인 여부와 상관없이 eaT 공고가 아니라고만 한다. 로그인 문제가 아닌데 로그인을
  // 하라고 하면 사장님이 엉뚱한 곳을 고친다(#281 지적 ㉑).
  if (reading === null) return { kind: 'eat-open-detail' };
  if (session === undefined) return { kind: 'checking' };
  if (session.kind === 'signed-out') return { kind: 'eatbid-sign-in' };
  if (session.kind === 'unavailable') return session;
  if (session.kind === 'needs-setup') return { kind: 'eatbid-setup' };
  const firm = reading.firm;
  if (firm === null) return { kind: 'eat-sign-in' };
  const bidNo = reading.bidNo;
  // eaT는 사업자번호를 공고 상세 화면의 데이터에만 둔다. 목록 화면에서는 로그인했어도 맞출 번호가 없으니 공고 상세가 아니라고 한다. 상세인데
  // 번호가 없으면 eaT가 그 데이터를 아직 받는 중이다.
  const businessNumber = firm.businessNumber;
  if (businessNumber === null) return bidNo === null ? { kind: 'eat-open-detail' } : { kind: 'checking' };
  if (match === undefined) return { kind: 'checking' };
  switch (match.kind) {
    case 'signed-out': return { kind: 'eatbid-sign-in' };
    case 'forbidden': return { kind: 'forbidden' };
    case 'unavailable': return match;
    case 'unregistered': return { kind: 'unregistered', businessNumber };
    default: break;
  }
  if (bidNo === null) return { kind: 'eat-open-detail' };
  if (value === undefined) return { kind: 'checking' };
  switch (value.kind) {
    case 'signed-out': return { kind: 'eatbid-sign-in' };
    case 'forbidden': return { kind: 'forbidden' };
    case 'unavailable': return value;
    default: return answeredBody(value.response, bidNo, facts);
  }
}

function answeredBody(response: BusinessBidValueV1Response, bidNo: string, facts: PanelFacts): PanelBody {
  if (response.state === 'auction-not-found') return { kind: 'no-value', state: { code: 'value.not-yet', schoolName: null } };
  const schoolName = response.auction.organizationLabel;
  // 옛 꼴(`include=business-value`를 모르는 서버)의 받지 않는 사업장이다. 지금 확장은 늘 새 꼴을 묻지만 판이 섞인 배포 사이를 위해 남긴다.
  if (response.state === 'business-not-enabled') return { kind: 'no-value', state: passState(facts.pass) };
  // 넣기는 Server가 알아본 공고번호로 다시 맞춘다. 패널이 읽은 번호와 표기가 다르면 넣기가 꺼진다(조건 5).
  const auctionBidNo = response.auction.displayBidNo ?? bidNo;
  const cell = response.value;
  if (cell?.state === 'no-pass') return { kind: 'no-value', state: passState(facts.pass) };
  if (cell?.state === 'not-offered') {
    return { kind: 'no-value', state: { code: 'value.not-offered', schoolName, floorRate: floorRateOf(response.auction.floorRate) } };
  }
  if (cell === null || !('position' in cell)) return { kind: 'no-value', state: { code: 'value.not-yet', schoolName } };
  const amount = serverWonDigits(cell.position.amount.amount);
  const ours: OurValue | null = amount === null ? null : { bidNo: auctionBidNo, amount, rate: cell.position.baseRelativeRate.value };
  const reading = facts.reading;
  return {
    kind: 'value',
    percent: ours === null ? formatPercent(cell.position.baseRelativeRate.value) : displayRate(ours, reading),
    won: formatWon(cell.position.amount.amount),
    copy: amount,
    copied: amount !== null && facts.copyAttempt?.text === amount ? facts.copyAttempt.outcome : null,
    fill: ours !== null && fillReady(reading, ours) ? { bidNo: ours.bidNo, amount: ours.amount } : null,
    result: ours === null ? null : attemptResult(reading, ours, facts.fillAttempt),
    passEnding: facts.pass?.state === 'active' && facts.pass.endingSoon
      ? Temporal.PlainDate.from(facts.pass.expiresOn)
      : null,
    models: response.state === 'valued' && response.valueModels != null ? panelModels(response.valueModels) : null,
  };
}

function passState(pass: PassFact | undefined): NoValueState {
  return pass?.state === 'ended' ? { code: 'value.pass-ended', expiresOn: Temporal.PlainDate.from(pass.expiresOn) } : { code: 'value.pass-waiting' };
}

/** wire의 하한율 글자(`88.000`)를 의미 값으로 옮긴다. 자릿수는 글자가 가진 그대로다 — 반올림하지 않는다. */
function floorRateOf(wire: { readonly value: string } | null): FloorRate | null {
  if (wire === null) return null;
  return floorRate(canonicalDecimal(wire.value, wire.value.split('.')[1]?.length ?? 0));
}

const WAITS_FOR_SITE: ReadonlySet<PanelBody['kind']> = new Set(['eatbid-sign-in', 'eatbid-setup', 'unregistered', 'forbidden']);

/** 사이트에서 로그인이나 등록을 마쳐야 풀리는 화면인지다. */
export function waitsForSite(facts: PanelFacts): boolean {
  return WAITS_FOR_SITE.has(panelView(facts).body.kind);
}
