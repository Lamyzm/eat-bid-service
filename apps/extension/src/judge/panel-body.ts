/**
 * @module 책임: 사이드 패널의 몸(맨 위 판의 상태 하나)이 가질 수 있는 갈래와, 모은 사실에서 그 하나를 고르는 규칙을 소유한다.
 *
 * 안내 갈래는 상태 사전(`@eatbid/state-words`)의 표지 하나씩에 대응한다(#383). 글은 사전이 갖고, 여기서는 어느 표지에 어떤 사실을 끼울지만
 * 정한다 — 넣을 공고 화면과 패널이 같은 사실을 다른 말로 부르지 않게 한다. 넣은 뒤와 개찰 뒤의 글은 notice-outcome이 정한다.
 */
import type { BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';
import { canonicalDecimal, floorRate, Temporal, type FloorRate } from '@eatbid/domain';
import { CUSTOMER_STATES } from '@eatbid/state-words';

import { displayRate, fieldAgainst, fillReady, serverWonDigits, type FillResult, type OurValue } from './amount-fill';
import { eatBidRate } from './eat-amount';
import { bidAccepted, type EatPageReading } from './eat-page';
import { mineBody, resultBody, waitingBody, type ClosedBody, type MineBody, type ResultBody, type SeenBid } from './notice-outcome';
import { CLOSED_NO_VALUE_CODE, notOfferedText, noValueCode, noValueReasonText, type NoValueReason } from './no-value';
import { recordLacksPass, type CopyAttempt, type PanelFacts, type UpdateProgress } from './panel-facts';
import type { PassFact } from './server-facts';
import { formatWon } from './value-format';
import { fixedRate, type RatedAmount } from './value-gap';

/**
 * 값이 안 뜨는 까닭이다. 어느 값을 낼지는 넣을 공고 화면과 같은 서버 판정이 정하고(#533), 패널은 그 칸의 까닭을 사전 표지 넷으로 옮긴다.
 * - 이용권이 없으면(`no-pass`) 이용권 기간으로 받은 적 없음(`value.pass-waiting`)과 끝남(`value.pass-ended`)을 가른다. 기간을 모르면
 *   받은 적 없음으로 둔다 — 만료일 없이 `이용권 만료`를 말할 수 없다.
 * - 마감된 공고는 까닭과 상관없이 `value.not-offered`다. 마감 전에는 기다리면 오는 값(`not-computed`)과 열린 공고에서 그 번호를 못 찾은 것은 `value.not-yet`, 이 공고에 내지 않는 값은 `value.not-offered`다.
 * 학교 이름·하한율은 공고 머리에 있을 때만 끼운다. 없으면 제목만 보인다.
 */
export type NoValueState =
  | { readonly code: 'value.pass-waiting' }
  | { readonly code: 'value.pass-ended'; readonly expiresOn: Temporal.PlainDate }
  | { readonly code: 'value.not-yet'; readonly schoolName: string | null }
  | { readonly code: 'value.not-offered'; readonly schoolName: string | null; readonly floorRate: FloorRate | null };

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
   * 추천이다. `percent`는 기초금액 대비 %(eaT 칸 옆 표시와 같은 버림), `won`은 넣을 금액이다(ADR 0074 % 주 표시).
   * `copy`는 복사할 원 단위 숫자다. `fill`은 금액 칸에 넣기 단추를 켤지다(ADR 0077). `result`는 칸에 금액이 있거나
   * 사용자가 넣기를 누른 뒤에만 있다.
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
    /** 이용권 만료일이 7일 안이면 그 날이다(`value.pass-ending` 칩). */
    readonly passEnding: Temporal.PlainDate | null;
  }
  /** 이미 넣은 공고의 내 값, 마감 뒤 넣은 기록이 없는 공고의 추천, 개찰 결과다(#1390). */
  | MineBody
  | ClosedBody
  | ResultBody
  /** eaT가 취소한 공고다. 값도 결과도 없다. */
  | { readonly kind: 'cancelled' }
  /** `eatbid.forbidden`. 이용권 상태와 합치지 않는다 — 합치면 이용권 있는 고객에게 이용권 글이 뜬다. */
  | { readonly kind: 'forbidden' }
  /** `block.read-failed`. 서버가 답한 실패면 그 요청 번호를 참조 번호로 보인다. */
  | { readonly kind: 'unavailable'; readonly referenceId: string | null };

/** 금액 넣기 단추가 페이지에 보낼 것이다. 공고번호를 함께 보내 페이지 쪽이 다시 맞춘다(조건 5). */
export interface FillOrder {
  readonly bidNo: string;
  readonly amount: string;
}

export function bodyOf(facts: PanelFacts): PanelBody {
  const body = settledBody(facts);
  // 넣은 공고의 추천도 복사할 수 있다. 누른 결과는 그 금액에만 붙인다.
  return body.kind === 'mine' && body.copy !== null && facts.copyAttempt?.text === body.copy ? { ...body, copied: facts.copyAttempt.outcome } : body;
}

function settledBody(facts: PanelFacts): PanelBody {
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
    default: return recordedBody(facts) ?? answeredBody(value.response, bidNo, facts);
  }
}

/**
 * 마감·개찰·취소된 공고는 공고 기록이 몸을 정한다. 값 응답은 열린 공고만 찾으므로 마감된 공고에서는 `auction-not-found`가 오고, 기록이 올 때까지
 * 불러오는 중으로 둔다 — `아직 계산 전`을 먼저 보였다가 결과로 바꾸지 않는다.
 */
function recordedBody(facts: PanelFacts): PanelBody | null {
  const { record, reading } = facts;
  const notFound = facts.value?.kind === 'answered' && facts.value.response.state === 'auction-not-found';
  if (record === undefined) return notFound ? { kind: 'checking' } : null;
  const seen = submitted(reading);
  if (record.kind === 'answered') {
    switch (record.response.state) {
      case 'no-pass': return withoutPass(facts, seen);
      case 'cancelled': return { kind: 'cancelled' };
      case 'opened': return resultBody(record.response, seen.bid);
      case 'waiting': {
        const { auction } = record.response;
        const lacks = recordLacksPass(record.response);
        const body = waitingBody(record.response, seen, lacks ? titleOf(passState(facts.pass)) : notOfferedText(auction.floorRate?.value ?? null));
        if (body !== null) return body;
        if (lacks) return { kind: 'no-value', state: passState(facts.pass) };
        return { kind: 'no-value', state: { code: CLOSED_NO_VALUE_CODE, schoolName: auction.organizationLabel, floorRate: floorRateOf(auction.floorRate) } };
      }
      default: break;
    }
  }
  if (!notFound) return null;
  if (record.kind === 'answered' && recordLacksPass(record.response)) return withoutPass(facts, seen);
  if (seen.accepted) return mineBody('넣음', seen.bid, null);
  return record.kind === 'unavailable' ? record : null;
}

/** 열린 공고에 값이 없는 까닭의 표지다. */
function missingValue(reason: NoValueReason, schoolName: string | null, floor: { readonly value: string } | null): NoValueState {
  const code = noValueCode(reason);
  return code === 'value.not-yet' ? { code, schoolName } : { code, schoolName, floorRate: floorRateOf(floor) };
}

/** eaT가 받았다고 한 투찰이다. 기초금액이나 넣은 금액을 못 읽었으면 %를 만들 수 없어 `bid`가 null이다. */
function submitted(reading: EatPageReading | null): SeenBid {
  const accepted = bidAccepted(reading);
  const base = reading?.amount?.baseAmount ?? null;
  if (reading?.submission?.kind !== 'submitted' || base === null) return { accepted, bid: null };
  const rate = eatBidRate(reading.submission.won, base);
  return { accepted, bid: rate === null ? null : { rate, amount: reading.submission.won } };
}

const titleOf = (state: NoValueState): string => CUSTOMER_STATES[state.code].title as string;

/** 이용권이 없거나 끝난 계정의 값 자리다. 넣은 공고면 넣은 값은 그대로 보이고 추천 자리에만 까닭을 적는다. */
function withoutPass(facts: PanelFacts, seen: SeenBid): PanelBody {
  const state = passState(facts.pass);
  return seen.accepted ? mineBody('넣음', seen.bid, { reason: titleOf(state) }) : { kind: 'no-value', state };
}

function answeredBody(response: BusinessBidValueV1Response, bidNo: string, facts: PanelFacts): PanelBody {
  const seen = submitted(facts.reading);
  if (response.state === 'auction-not-found') return { kind: 'no-value', state: { code: 'value.not-yet', schoolName: null } };
  const schoolName = response.auction.organizationLabel;
  // 옛 꼴(`include=business-value`를 모르는 서버)의 받지 않는 사업장이다. 지금 확장은 늘 새 꼴을 묻지만 판이 섞인 배포 사이를 위해 남긴다.
  if (response.state === 'business-not-enabled') return withoutPass(facts, seen);
  // 넣기는 Server가 알아본 공고번호로 다시 맞춘다. 패널이 읽은 번호와 표기가 다르면 넣기가 꺼진다(조건 5).
  const auctionBidNo = response.auction.displayBidNo ?? bidNo;
  const cell = response.value;
  if (cell?.state === 'no-pass') return withoutPass(facts, seen);
  if (cell === null || !('position' in cell)) {
    const reason = cell?.state === 'not-offered' ? 'not-offered' : 'not-computed';
    if (seen.accepted) return mineBody('넣음', seen.bid, { reason: noValueReasonText(reason, response.auction.floorRate?.value ?? null) });
    return { kind: 'no-value', state: missingValue(reason, schoolName, response.auction.floorRate) };
  }
  const amount = serverWonDigits(cell.position.amount.amount);
  const ours: OurValue | null = amount === null ? null : { bidNo: auctionBidNo, amount, rate: cell.position.baseRelativeRate.value };
  const reading = facts.reading;
  // 늘 소수 셋째 자리다. 지난 낙찰, 넣은 값과 나란히 놓여 자릿수가 다르면 견주기 어렵다.
  const percent = fixedRate(ours === null ? cell.position.baseRelativeRate.value : displayRate(ours, reading));
  if (seen.accepted) {
    // eaT가 투찰을 받은 공고에는 다시 넣을 칸이 없다. 넣은 값을 크게 보이고 추천은 맞대어 보인다.
    return mineBody('넣음', seen.bid, { rate: percent, amount: cell.position.amount.amount });
  }
  return {
    kind: 'value',
    percent,
    won: formatWon(cell.position.amount.amount),
    copy: amount,
    copied: amount !== null && facts.copyAttempt?.text === amount ? facts.copyAttempt.outcome : null,
    fill: ours !== null && fillReady(reading, ours) ? { bidNo: ours.bidNo, amount: ours.amount } : null,
    result: ours === null ? null : fieldAgainst(reading, ours, facts.fillAttempt),
    passEnding: facts.pass?.state === 'active' && facts.pass.endingSoon
      ? Temporal.PlainDate.from(facts.pass.expiresOn)
      : null,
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
