/**
 * @module 책임: eaT 화면에서 읽은 두 사실(지금 연 공고의 공고번호, eaT에 로그인한 업체)의 모양과, 화면 글자를 그 모양으로 맞추는
 * 순수 규칙을 소유한다. 화면의 어디를 읽는지는 eat-adapter가, 읽은 값으로 무엇을 보일지는 panel이 정한다.
 */
import { normalizeBusinessNumber } from '@eatbid/contracts/atoms/business-number';
import { readEatBidNumber } from '@eatbid/contracts/atoms/eat-bid-number';

/** eaT에 로그인한 업체다. 사업자번호는 우리 등록과 맞추는 데만 쓴다 — 다른 업체 정보는 읽지 않는다(#270). */
export interface EatLoginFirm {
  /** 하이픈을 걷은 열 자리 숫자다. 체크디짓은 보지 않는다 — eaT가 보인 번호를 그대로 맞춘다. */
  readonly businessNumber: string;
  /** 화면에 보인 업체 이름이다. 못 읽었으면 null이다. 이름은 표시에만 쓰고 맞추기에 쓰지 않는다(AGENTS 2). */
  readonly name: string | null;
}

/** 탭 하나에서 읽은 것이다. 공고 상세가 아니면 공고번호가, eaT에 로그인하지 않았으면 업체가 null이다. */
export interface EatPageReading {
  readonly bidNo: string | null;
  readonly firm: EatLoginFirm | null;
}

/** 화면 글자 셋이다. 그 자리가 화면에 없으면 null이다. */
export interface EatPageTexts {
  readonly bidNumber: string | null;
  readonly firmName: string | null;
  readonly businessNumber: string | null;
}

const BUSINESS_NUMBER_DIGITS = /^[0-9]{10}$/u;

/**
 * 꼴이 맞을 때만 값을 낸다. 비슷한 글자를 고쳐 맞추면 다른 공고·다른 업체의 값을 보이게 된다 — 못 읽은 것은 못 읽은 상태로 둔다
 * (AGENTS 3).
 */
export function readingFromTexts(texts: EatPageTexts): EatPageReading {
  const bidNo = texts.bidNumber === null ? null : readEatBidNumber(texts.bidNumber);
  const digits = texts.businessNumber === null ? null : normalizeBusinessNumber(texts.businessNumber.trim());
  const name = texts.firmName?.trim() ?? '';
  const firm = digits !== null && BUSINESS_NUMBER_DIGITS.test(digits)
    ? { businessNumber: digits, name: name.length > 0 ? name : null }
    : null;
  return { bidNo, firm };
}

/** 같은 읽기인지다. 화면이 다시 그려질 때마다 패널을 깨우지 않으려고 본다. */
export function sameReading(left: EatPageReading, right: EatPageReading): boolean {
  return left.bidNo === right.bidNo
    && left.firm?.businessNumber === right.firm?.businessNumber
    && left.firm?.name === right.firm?.name;
}

/**
 * 다른 실행 맥락(eaT 탭의 content script)에서 건너온 값을 다시 확인한다. 꼴이 어긋나면 읽지 못한 것으로 본다 — 확장이 판이 다른
 * content script와 섞여 돌 때(갱신 직후 열린 탭) 엉뚱한 값을 믿지 않기 위해서다.
 */
export function parseEatPageReading(value: unknown): EatPageReading | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as { bidNo?: unknown; firm?: unknown };
  const bidNo = typeof candidate.bidNo === 'string' ? readEatBidNumber(candidate.bidNo) : null;
  if (candidate.bidNo !== null && bidNo === null) return null;
  if (candidate.firm === null) return { bidNo, firm: null };
  if (typeof candidate.firm !== 'object' || candidate.firm === undefined) return null;
  const firm = candidate.firm as { businessNumber?: unknown; name?: unknown };
  if (typeof firm.businessNumber !== 'string' || !BUSINESS_NUMBER_DIGITS.test(firm.businessNumber)) return null;
  if (firm.name !== null && typeof firm.name !== 'string') return null;
  return { bidNo, firm: { businessNumber: firm.businessNumber, name: firm.name } };
}

/** 사람이 읽는 사업자번호 표기(123-45-67890)다. 열 자리가 아니면 그대로 둔다. */
export function formatBusinessNumber(digits: string): string {
  return BUSINESS_NUMBER_DIGITS.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : digits;
}
