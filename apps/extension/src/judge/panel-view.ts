/**
 * @module 책임: 사이드 패널이 지금 보일 한 장(머리의 업체·로그인 칩 둘, 몸의 상태 하나)을 eaT 읽기와 Server 사실에서 정하는 순서와,
 * 값·공고 머리를 사람이 읽는 글자로 바꾸는 표기 규칙을 소유한다(#270 시안 "확장 사이드 패널 · 아홉 상태").
 *
 * 순서가 곧 규칙이다: eatbid 로그인 → eaT 로그인 → 등록 맞추기 → 공고번호 → 값. 앞 단계가 막히면 뒤 단계의 요청을 보내지 않는다 —
 * 로그아웃 상태나 등록 안 된 업체로 값 요청이 나가지 않는다는 인수 기준이 이 순서에서 나온다.
 */
import type { BusinessBidValueAuctionWire, BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { displayRate, fillReady, fillResult, serverWonDigits, type FillResult, type OurValue } from './amount-fill';
import type { EatBidAbility, EatPageReading, EatScreen } from './eat-page';
import type { BidValueFact, BusinessMatch, SessionFact } from './server-facts';

/** 공고 머리 세 줄이다. 학교(기관) 이름, 공고번호, 하한율과 마감. 모르는 줄은 null이다. */
export interface AuctionHead {
  readonly organization: string | null;
  readonly bidNo: string;
  readonly meta: string | null;
}

/** 시안의 상태 번호를 주석으로 단다. 이미 넣은 금액과의 대조(③의 "넣은 금액")는 그 화면을 실측한 뒤 더한다. */
export type PanelBody =
  | { readonly kind: 'checking' }
  /** ⑥ */
  | { readonly kind: 'eatbid-sign-in' }
  | { readonly kind: 'eatbid-setup' }
  /** ⑨ */
  | { readonly kind: 'eat-sign-in' }
  /** ⑦ 사업자번호는 열 자리 숫자다. 사이트 등록 화면에 채워 넘긴다. */
  | { readonly kind: 'unregistered'; readonly businessNumber: string }
  /** ⑤ */
  | { readonly kind: 'no-bid-number' }
  /** 열린 공고 중에 그 번호가 없다. 시안 ④와 같은 문장을 머리 없이 보인다. */
  | { readonly kind: 'auction-unknown'; readonly bidNo: string }
  /** ⑧ */
  | { readonly kind: 'not-enabled'; readonly auction: AuctionHead }
  /** ④ */
  | { readonly kind: 'no-value'; readonly auction: AuctionHead }
  /**
   * ① `percent`는 기초금액 대비 %(eaT 칸 옆 표시와 같은 버림), `won`은 넣을 금액이다(ADR 0074 % 주 표시). `copy`는 복사할 원 단위
   * 숫자다. `fill`은 금액 넣기 단추를 켤지다(ADR 0077). `result`는 사용자가 금액 넣기를 누른 뒤에만 있다: ② 들어감, 다름.
   */
  | {
    readonly kind: 'value';
    readonly auction: AuctionHead;
    readonly percent: string;
    readonly won: string;
    readonly copy: string | null;
    readonly fill: FillOrder | null;
    readonly result: FillResult | null;
  }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unavailable' };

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
  readonly eatSignedIn: boolean;
  readonly eatbidSignedIn: boolean;
  /** 설정 칸에 보일 사이트 계정이다. 로그인하지 않았으면 null이다. */
  readonly account: string | null;
  /** 공고 상세 화면이 아니면 null이다. */
  readonly bidPlace: EatBidPlace | null;
  readonly body: PanelBody;
}

/** 패널이 모은 사실이다. 아직 묻지 않았거나 앞 단계에서 멈춰 묻지 않을 것은 undefined다. */
export interface PanelFacts {
  readonly reading: EatPageReading | null;
  readonly session: SessionFact | undefined;
  readonly match?: BusinessMatch;
  readonly value?: BidValueFact;
  /** 사용자가 금액 넣기를 누른 공고번호다. 다른 공고로 옮기면 패널이 지운다. */
  readonly filledBidNo?: string;
}

/** 다음에 Server에 물을 것이다. 순서 규칙을 패널 코드가 다시 쓰지 않게 판단이 정한다. */
export type NextRequest =
  | { readonly kind: 'session' }
  | { readonly kind: 'businesses'; readonly businessNumber: string }
  | { readonly kind: 'bid-value'; readonly businessId: string; readonly bidNo: string }
  | { readonly kind: 'none' };

export function nextRequest(facts: PanelFacts): NextRequest {
  if (facts.session === undefined) return { kind: 'session' };
  if (facts.session.kind !== 'signed-in') return { kind: 'none' };
  const businessNumber = facts.reading?.firm?.businessNumber ?? null;
  if (businessNumber === null) return { kind: 'none' };
  if (facts.match === undefined) return { kind: 'businesses', businessNumber };
  const bidNo = facts.reading?.bidNo ?? null;
  if (facts.match.kind !== 'matched' || bidNo === null) return { kind: 'none' };
  if (facts.value === undefined) return { kind: 'bid-value', businessId: facts.match.businessId, bidNo };
  return { kind: 'none' };
}

export function panelView(facts: PanelFacts): PanelView {
  const firm = facts.reading?.firm ?? null;
  const matchedLabel = facts.match?.kind === 'matched' ? facts.match.label : null;
  const session = facts.session;
  const account = session?.kind === 'signed-in' || session?.kind === 'needs-setup' ? session.account : null;
  const screen = facts.reading?.screen ?? null;
  const base = {
    firmName: firm === null ? null : firm.name ?? matchedLabel,
    eatSignedIn: firm !== null,
    eatbidSignedIn: session?.kind === 'signed-in' || session?.kind === 'needs-setup',
    account,
    bidPlace: screen === null ? null : { screen, ability: facts.reading?.ability ?? null },
  };
  return { ...base, body: bodyOf(facts) };
}

function bodyOf(facts: PanelFacts): PanelBody {
  const { session, reading, match, value } = facts;
  if (session === undefined) return { kind: 'checking' };
  if (session.kind === 'signed-out') return { kind: 'eatbid-sign-in' };
  if (session.kind === 'unavailable') return { kind: 'unavailable' };
  if (session.kind === 'needs-setup') return { kind: 'eatbid-setup' };
  const firm = reading?.firm ?? null;
  if (firm === null) return { kind: 'eat-sign-in' };
  const bidNo = reading?.bidNo ?? null;
  // eaT는 사업자번호를 공고 상세 화면의 데이터에만 둔다. 목록 화면에서는 로그인했어도 맞출 번호가 없으니 공고를 열라고 한다. 상세인데
  // 번호가 없으면 eaT가 그 데이터를 아직 받는 중이다.
  const businessNumber = firm.businessNumber;
  if (businessNumber === null) return bidNo === null ? { kind: 'no-bid-number' } : { kind: 'checking' };
  if (match === undefined) return { kind: 'checking' };
  switch (match.kind) {
    case 'signed-out': return { kind: 'eatbid-sign-in' };
    case 'forbidden': return { kind: 'forbidden' };
    case 'unavailable': return { kind: 'unavailable' };
    case 'unregistered': return { kind: 'unregistered', businessNumber };
    default: break;
  }
  if (bidNo === null) return { kind: 'no-bid-number' };
  if (value === undefined) return { kind: 'checking' };
  switch (value.kind) {
    case 'signed-out': return { kind: 'eatbid-sign-in' };
    case 'forbidden': return { kind: 'forbidden' };
    case 'unavailable': return { kind: 'unavailable' };
    default: return answeredBody(value.response, bidNo, facts);
  }
}

function answeredBody(response: BusinessBidValueV1Response, bidNo: string, facts: PanelFacts): PanelBody {
  if (response.state === 'auction-not-found') return { kind: 'auction-unknown', bidNo };
  const auction = auctionHead(response.auction, bidNo);
  if (response.state === 'business-not-enabled') return { kind: 'not-enabled', auction };
  const cell = response.value;
  if (cell === null || cell.state === 'not-applicable') return { kind: 'no-value', auction };
  const amount = serverWonDigits(cell.position.amount.amount);
  const ours: OurValue | null = amount === null ? null : { bidNo: auction.bidNo, amount, rate: cell.position.baseRelativeRate.value };
  const reading = facts.reading;
  return {
    kind: 'value',
    auction,
    percent: ours === null ? formatPercent(cell.position.baseRelativeRate.value) : displayRate(ours, reading),
    won: formatWon(cell.position.amount.amount),
    copy: amount,
    fill: ours !== null && fillReady(reading, ours) ? { bidNo: ours.bidNo, amount: ours.amount } : null,
    result: ours !== null && facts.filledBidNo === ours.bidNo ? fillResult(reading, ours) : null,
  };
}

function auctionHead(auction: BusinessBidValueAuctionWire, bidNo: string): AuctionHead {
  const parts = [
    auction.floorRate === null ? null : `하한 ${formatPercent(auction.floorRate.value, 0)}%`,
    auction.closesAt === null ? null : `${formatKstDeadline(auction.closesAt)} 마감`,
  ].filter((part): part is string => part !== null);
  return {
    organization: auction.organizationLabel,
    bidNo: auction.displayBidNo ?? bidNo,
    meta: parts.length === 0 ? null : parts.join(' · '),
  };
}

/**
 * 소수 끝의 0을 걷되 `minimumFraction` 자리까지는 남긴다. 기초금액 대비 %는 하한 90 공고에서 소수 셋째 자리로 떨어지므로(배수
 * 0.0001 × 90) 시안처럼 89.217로 보이고, 넷째 자리가 0이 아니면 자르지 않는다 — 반올림한 %로 금액을 다시 셈하면 원 단위가 어긋난다.
 */
export function formatPercent(decimalText: string, minimumFraction = 3): string {
  const [whole, fraction = ''] = decimalText.split('.');
  let kept = fraction;
  while (kept.length > minimumFraction && kept.endsWith('0')) kept = kept.slice(0, -1);
  return kept.length === 0 ? `${whole}` : `${whole}.${kept}`;
}

/** 금액은 원 단위 올림이라 소수가 늘 .00이다. 혹시 남으면 자르지 않고 보인다. */
export function formatWon(amountText: string): string {
  const [whole = '', fraction = ''] = amountText.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
  return /^0*$/u.test(fraction) ? grouped : `${grouped}.${fraction}`;
}

/** eaT 마감은 한국 시각으로 말한다. 사용자 PC 시간대가 무엇이든 KST로 보인다. */
export function formatKstDeadline(instantText: string): string {
  const at = Temporal.Instant.from(instantText).toZonedDateTimeISO('Asia/Seoul');
  const time = `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`;
  return `${at.month}월 ${at.day}일 ${time}`;
}
