/**
 * @module 책임: eaT 탭에서 읽은 사실(지금 연 화면의 종류와 공고번호, eaT에 로그인한 업체, eaT가 낸 넣을 수 있음 판정)의 모양과,
 * eaT 페이지 상태 값을 그 모양으로 맞추는 순수 규칙을 소유한다. 그 값을 eaT의 어디서 꺼내는지는 eat-adapter가, 읽은 값으로 무엇을
 * 보일지는 panel이 정한다.
 */
import { normalizeBusinessNumber } from '@eatbid/contracts/atoms/business-number';
import { readEatBidNumber } from '@eatbid/contracts/atoms/eat-bid-number';

import { amountFromState, parseEatAmount, wonDigits, type EatAmountReading } from './eat-amount';
import { screenOf, type EatPageState, type EatScreen } from './eat-page-state';

export { screenOf, type EatScreen } from './eat-page-state';

/** eaT에 로그인한 업체다. 사업자번호는 우리 등록과 맞추는 데만 쓴다 — 다른 업체 정보는 읽지 않는다(#270). */
export interface EatLoginFirm {
  /**
   * 하이픈을 걷은 열 자리 숫자다. 체크디짓은 보지 않는다 — eaT가 가진 번호를 그대로 맞춘다. eaT는 이 번호를 공고 상세 화면의
   * 데이터에만 두므로(2026-12-06 실측) 목록 화면에서는 로그인했어도 null이다.
   */
  readonly businessNumber: string | null;
  /** 업체 이름이다. 못 읽었으면 null이다. 이름은 표시에만 쓰고 맞추기에 쓰지 않는다(AGENTS 2). */
  readonly name: string | null;
}

/**
 * eaT가 그 업체에게 낸 판정이다. 금액 칸이 보여도 넣을 수 있다는 뜻이 아니다 — 마감 공고에서도 금액 칸은 켜져 있다(실측). 사유는
 * eaT가 쓴 글 그대로이고 비었으면 null이다.
 */
export type EatBidAbility = { readonly able: true } | { readonly able: false; readonly reason: string | null };

/**
 * eaT가 그 업체의 투찰로 가진 입찰금액이다(`ds_eftInfo.EFT_ALL_AMT`). `none`은 아직 안 넣음(eaT가 값을 비워 둠, 실측), `submitted`는
 * 쉼표 없는 원 단위 숫자 글자다. 사용자가 금액 칸에 치는 중인 값(`amount`)과 다르다 — 그것은 제출 전이다.
 */
export type EatSubmission = { readonly kind: 'none' } | { readonly kind: 'submitted'; readonly won: string };

/**
 * 꼴이 어긋나면(소수·음수·0·다른 글자) 못 읽은 것이라 null이다. 못 읽은 것을 "안 넣음"으로 고쳐 남기면 넣은 공고가 안 넣은 공고로
 * 기록된다(AGENTS 3). 0원 투찰은 있을 수 없어 0도 못 읽은 것으로 둔다.
 */
export function submissionFromState(raw: string | null): EatSubmission | null {
  if (raw === null || raw.trim() === '') return { kind: 'none' };
  const won = wonDigits(raw);
  return won === null || won === '0' ? null : { kind: 'submitted', won };
}

/** eaT가 이미 투찰한 업체에게 보이는 사유다("이미 응찰하셨습니다.", 2026-12 운영 관측). */
const ALREADY_BID = /이미\s*응찰/u;

/**
 * eaT는 이미 응찰했다고 하는데 금액이 비어 있으면 안 넣은 것이 아니라 금액을 못 읽은 것이다. Nexacro는 금액 열에 숫자가 아닌
 * 글자(가린 금액)가 오면 버리므로 빈 값만 보고는 가를 수 없다(#1351).
 */
function submissionBeside(ability: EatBidAbility | null, raw: string | null): EatSubmission | null {
  const submission = submissionFromState(raw);
  const alreadyBid = ability?.able === false && ALREADY_BID.test(ability.reason ?? '');
  return alreadyBid && submission?.kind === 'none' ? null : submission;
}

/**
 * 탭 하나에서 읽은 것이다. 공고 상세가 아니면 화면·공고번호·판정·금액 쪽이, eaT에 로그인하지 않았으면 업체가 null이다.
 * 금액 쪽(`amount`)은 사용자가 칸에 치는 동안에도 바뀐다 — 어느 공고·어느 업체인지(앞의 넷)와 따로 본다.
 */
export interface EatPageReading {
  readonly screen: EatScreen | null;
  readonly bidNo: string | null;
  readonly firm: EatLoginFirm | null;
  readonly ability: EatBidAbility | null;
  readonly amount: EatAmountReading | null;
  /** 공고 상세가 아니거나 못 읽었으면 null이다. */
  readonly submission: EatSubmission | null;
}

const BUSINESS_NUMBER_DIGITS = /^[0-9]{10}$/u;
/** eaT 업체 코드는 숫자다(실측 여섯 자리). 비었거나 숫자가 아니면 로그인하지 않은 것으로 본다. */
const FIRM_CODE = /^[0-9]+$/u;

function trimmed(text: string | null): string | null {
  const value = text?.trim() ?? '';
  return value.length > 0 ? value : null;
}

/**
 * 꼴이 맞을 때만 값을 낸다. 비슷한 글자를 고쳐 맞추면 다른 공고·다른 업체의 값을 보이게 된다 — 못 읽은 것은 못 읽은 상태로 둔다
 * (AGENTS 3). 판정은 Y·N만 믿고 다른 글자는 모름(null)이다.
 */
export function readingFromState(state: EatPageState): EatPageReading {
  const signedIn = FIRM_CODE.test(state.signedInFirmCode?.trim() ?? '');
  const screen = screenOf(state.screenUrl);
  const onDetail = screen !== null;
  const digits = onDetail && state.businessNumber !== null ? normalizeBusinessNumber(state.businessNumber.trim()) : null;
  const firm = signedIn
    ? {
        businessNumber: digits !== null && BUSINESS_NUMBER_DIGITS.test(digits) ? digits : null,
        // 머리의 업체 이름 글자는 잘려 있어(실측 "(주)오뚜..") 데이터의 이름을 쓴다. 상세 데이터의 이름이 우선이다.
        name: (onDetail ? trimmed(state.detailFirmName) : null) ?? trimmed(state.signedInFirmName),
      }
    : null;
  const yn = onDetail ? state.bidAbleYn?.trim() : undefined;
  const ability: EatBidAbility | null = yn === 'Y' ? { able: true } : yn === 'N' ? { able: false, reason: trimmed(state.bidLimitReason) } : null;
  return {
    screen,
    bidNo: onDetail && state.bidNumber !== null ? readEatBidNumber(state.bidNumber) : null,
    firm,
    ability,
    amount: onDetail ? amountFromState(state, screen === 'bid') : null,
    submission: onDetail ? submissionBeside(ability, state.submittedAmount) : null,
  };
}

function sameAbility(left: EatBidAbility | null, right: EatBidAbility | null): boolean {
  if (left === null || right === null) return left === right;
  if (left.able !== right.able) return false;
  return left.able || (right.able === false && left.reason === right.reason);
}

/**
 * 같은 공고·같은 업체의 읽기인지다(금액 쪽은 보지 않는다). 다르면 패널이 Server에 다시 묻고, 같으면 금액 쪽만 다시 그린다 — 사용자가
 * 칸에 칠 때마다 값을 다시 물으면 값 표시 장부가 부풀어 오른다.
 */
export function sameReading(left: EatPageReading, right: EatPageReading): boolean {
  return left.screen === right.screen
    && left.bidNo === right.bidNo
    && (left.firm === null) === (right.firm === null)
    && left.firm?.businessNumber === right.firm?.businessNumber
    && left.firm?.name === right.firm?.name
    && sameAbility(left.ability, right.ability)
    // 넣은 금액이 생기면(투찰 뒤 eaT가 상세를 다시 읽음) 새 관측이라 다시 모은다.
    && left.submission?.kind === right.submission?.kind
    && (left.submission?.kind === 'submitted' ? left.submission.won : null)
      === (right.submission?.kind === 'submitted' ? right.submission.won : null);
}

function parseFirm(value: unknown): EatLoginFirm | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'object' || value === undefined) return undefined;
  const firm = value as { businessNumber?: unknown; name?: unknown };
  const businessNumber = firm.businessNumber;
  if (businessNumber !== null && (typeof businessNumber !== 'string' || !BUSINESS_NUMBER_DIGITS.test(businessNumber))) return undefined;
  if (firm.name !== null && typeof firm.name !== 'string') return undefined;
  return { businessNumber, name: firm.name };
}

function parseAbility(value: unknown): EatBidAbility | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'object' || value === undefined) return undefined;
  const ability = value as { able?: unknown; reason?: unknown };
  if (ability.able === true) return { able: true };
  if (ability.able !== false || (ability.reason !== null && typeof ability.reason !== 'string')) return undefined;
  return { able: false, reason: ability.reason };
}

function parseSubmission(value: unknown): EatSubmission | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'object' || value === undefined) return undefined;
  const submission = value as { kind?: unknown; won?: unknown };
  if (submission.kind === 'none') return { kind: 'none' };
  if (submission.kind !== 'submitted' || typeof submission.won !== 'string' || !/^[1-9][0-9]*$/u.test(submission.won)) return undefined;
  return { kind: 'submitted', won: submission.won };
}

/**
 * 다른 실행 맥락(eaT 탭의 content script)에서 건너온 읽기를 다시 확인한다. 꼴이 어긋나면 읽지 못한 것으로 본다 — 확장이 판이 다른
 * content script와 섞여 돌 때(갱신 직후 열린 탭) 엉뚱한 값을 믿지 않기 위해서다.
 */
export function parseEatPageReading(value: unknown): EatPageReading | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as { screen?: unknown; bidNo?: unknown; firm?: unknown; ability?: unknown; amount?: unknown; submission?: unknown };
  const screen = candidate.screen === 'bid' || candidate.screen === 'view-only' ? candidate.screen : candidate.screen === null ? null : undefined;
  const bidNo = typeof candidate.bidNo === 'string' ? readEatBidNumber(candidate.bidNo) : null;
  const firm = parseFirm(candidate.firm);
  const ability = parseAbility(candidate.ability);
  const amount = parseEatAmount(candidate.amount);
  const submission = parseSubmission(candidate.submission);
  if (screen === undefined || firm === undefined || ability === undefined || amount === undefined || submission === undefined) return null;
  if (candidate.bidNo !== null && bidNo === null) return null;
  return { screen, bidNo, firm, ability, amount, submission };
}

/**
 * eaT가 이 공고의 투찰을 이미 받았다고 말했는지다. 넣은 금액을 읽지 못한 때(`submission`이 null)에도 참일 수 있다 — 금액을 모른다고 안 넣은 공고로
 * 보이면 두 번 넣게 한다.
 */
export function bidAccepted(reading: EatPageReading | null): boolean {
  if (reading?.submission?.kind === 'submitted') return true;
  return reading?.ability?.able === false && ALREADY_BID.test(reading.ability.reason ?? '');
}

/** 사람이 읽는 사업자번호 표기(123-45-67890)다. 열 자리가 아니면 그대로 둔다. */
export function formatBusinessNumber(digits: string): string {
  return BUSINESS_NUMBER_DIGITS.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : digits;
}
