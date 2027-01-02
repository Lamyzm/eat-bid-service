/**
 * @module 책임: 화면에 보이는 숫자 표기(세 자리 쉼표·원·건·%·%p)의 유일한 주인이다. 같은 숫자가 화면마다 다른 꼴로 보이지 않게
 * 쉼표를 넣는 곳을 여기 하나로 모으고, `toLocaleString`·`Intl.NumberFormat`은 architecture:check가 이 파일 밖에서 막는다(#240).
 *
 * 금액과 비율은 계약에서 십진 문자열로 오므로 문자열 그대로 다룬다. Number로 바꾸면 큰 금액과 소수 셋째 자리가 흔들린다(AGENTS 15).
 * 값의 뜻(기초금액 대비 %인지)은 부르는 쪽이 이름으로 붙이고, 여기서는 꼴만 맞춘다.
 */

import type { Temporal } from '@eatbid/domain';

const GROUPING = /\B(?=(\d{3})+(?!\d))/g;
const MINUS = '\u2212';

/** "1234567" → "1,234,567". 소수부와 부호는 그대로 둔다. 숫자가 아닌 글은 손대지 않고 돌려준다. */
export function groupDigits(value: string | number | bigint): string {
  const text = String(value);
  const match = /^(-?)(\d+)(\.\d+)?$/.exec(text);
  if (match === null) return text;
  const [, sign = '', whole = '', fraction = ''] = match;
  return `${sign}${whole.replace(GROUPING, ',')}${fraction}`;
}

/** 건수: 3 → "3건". */
export function formatCount(count: number, unit = '건'): string {
  return `${groupDigits(count)}${unit}`;
}

/** 원 금액: "7761885" → "7,761,885원". */
export function formatWon(amount: string | bigint): string {
  return `${groupDigits(amount)}원`;
}

/** 계약의 금액 글에서 입력 칸에 그대로 붙일 숫자를 뽑는다: "7761885.00" → "7761885". 전 단위가 0일 때만 떼고 0이 아니면 그대로 둔다. */
export function wonDigits(amount: string): string {
  return amount.replace(/\.0+$/, '');
}

/** 계약의 금액 글을 원 단위로 보인다: "7761885.00" → "7,761,885원". */
export function formatWonAmount(amount: string): string {
  return formatWon(wonDigits(amount));
}

/** 만 원 단위로 반올림한 금액: 1284 → "1,284만 원". 낙찰 금액 합처럼 원 단위가 읽히지 않는 큰 합계에만 쓴다. */
export function formatManWon(tenThousands: string | bigint): string {
  return `${groupDigits(tenThousands)}만 원`;
}

const TEN_THOUSAND = BigInt(10_000);

/**
 * 원 금액을 만 원 단위로 반올림해 `억`과 `만`으로 끊는다: "183191234" → "1억 8,319만 원", "300000000" → "3억 원". 한 해 낙찰 금액처럼 자릿수가 커서
 * 원 단위가 읽히지 않는 합계에만 쓴다. 만 원이 안 되는 금액은 원 그대로다.
 */
export function formatEokWon(amount: string): string {
  const [whole = '0'] = amount.split('.');
  const won = BigInt(whole);
  if (won < TEN_THOUSAND) return formatWon(won);
  const tenThousands = (won + TEN_THOUSAND / BigInt(2)) / TEN_THOUSAND;
  const eok = tenThousands / TEN_THOUSAND;
  const rest = tenThousands % TEN_THOUSAND;
  const parts = [
    eok > BigInt(0) ? `${groupDigits(eok)}억` : null,
    rest > BigInt(0) ? `${groupDigits(rest)}만` : null
  ].filter((part) => part !== null);
  return `${parts.join(' ')} 원`;
}

/**
 * 원 금액을 반올림하지 않고 `억`과 `만`으로 끊는다: "104049000" → "1억 404만 9,000원". 업체가 자기 장부와 맞춰 보는 합계처럼 원 단위까지 맞아야
 * 하는 자리에 쓴다.
 */
export function formatExactEokWon(amount: string): string {
  const [whole = '0'] = amount.split('.');
  const won = BigInt(whole);
  const parts = [
    { count: won / (TEN_THOUSAND * TEN_THOUSAND), unit: '억' },
    { count: (won / TEN_THOUSAND) % TEN_THOUSAND, unit: '만' },
    { count: won % TEN_THOUSAND, unit: '' }
  ].filter(({ count }) => count > BigInt(0));
  return parts.length === 0
    ? formatWon(won)
    : `${parts.map(({ count, unit }) => `${groupDigits(count)}${unit}`).join(' ')}원`;
}

/** 비율: "89.685" → "89.685%". 자릿수는 계약이 정한 그대로 둔다. */
export function formatPercent(value: string): string {
  return `${value}%`;
}

/**
 * 십진 문자열을 소수 `scale` 자리로 맞춘다(반올림은 0에서 먼 쪽). Number를 거치지 않아 소수 셋째 자리가 흔들리지 않는다.
 * 부호와 숫자 부분을 나눠 돌려주므로 부호 꼴(U+2212·+)은 부르는 쪽이 정한다.
 */
function roundDecimal(value: string, scale: number): { negative: boolean; digits: string } {
  const match = /^([+-]?)(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (match === null) throw new RangeError(`십진 문자열이 아니다: ${value}`);
  const [, sign = '', whole = '', fraction = ''] = match;
  const kept = `${whole}${fraction.slice(0, scale).padEnd(scale, '0')}`;
  const roundUp = (fraction[scale] ?? '0') >= '5';
  const scaled = (BigInt(kept) + BigInt(roundUp ? 1 : 0)).toString().padStart(scale + 1, '0');
  const integer = scaled.slice(0, scaled.length - scale);
  const digits = scale === 0 ? integer : `${integer}.${scaled.slice(scaled.length - scale)}`;
  return { negative: sign === '-' && /[1-9]/.test(digits), digits };
}

/**
 * 기초금액 대비 값의 %다. 넣은 값, eatbid 추천, 하한, 낙찰값과 그 가운데 값을 모두 이 함수로 적는다. eaT가 금액 칸 옆에 보이는 투찰률처럼 소수 셋째
 * 자리에서 **버린다**(88.5859 → 88.585%). 확장 패널도 같은 규칙이라, 서버가 같은 값을 주면 어느 화면에서나 같은 글자다(#1058, #1603). 두 값의 차이는
 * `value-gap`으로 뺀다.
 *
 * 같은 금액이라도 개찰 뒤에는 0.001 낮게 적힐 수 있다. 서버가 개찰 뒤의 %를 금액이 아니라 명단의 투찰률(셋째 자리에서 버린 예정가격 대비 %)에서 되돌려
 * 구하기 때문이다. 이 함수로는 맞출 수 없다.
 *
 * 끝의 0은 남긴다(88.4 → 88.400%). 사이트는 값을 열로 늘어놓아 tabular 숫자의 소수점 자리를 맞춰 읽게 하고, 확장은 한 값만 크게 보이며
 * eaT 글자를 따라 끝 0을 지운다 — 자리 맞춤만 다르고 값은 같다.
 */
export function formatValuePercent(value: string): string {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (match === null) throw new RangeError(`십진 문자열이 아니다: ${value}`);
  const [, whole = '', fraction = ''] = match;
  return `${groupDigits(whole)}.${fraction.padEnd(3, '0').slice(0, 3)}%`;
}

/**
 * %를 뗀 숫자다: "90.111%" → "90.111". 열 머리가 무엇의 값인지 말하고 같은 값이 위아래로 이어지는 좁은 표에만 쓴다. 숫자 하나가 혼자 서는 자리에는 %를
 * 붙인다.
 */
export function withoutPercent(text: string): string {
  return text.replace(/%$/, '');
}

/**
 * 두 % 사이의 차이(%p): 부호를 늘 붙이고 빼기는 U+2212다. "-0.19" → "−0.190%p", "0.025" → "+0.025%p", 0 → "0.000%p".
 * 하이픈(-)은 글꼴에 따라 짧아 부호가 묻히므로 수학 빼기 글자를 쓴다. 하한율 차이와 하한선 차이를 섞지 않는 것은 부르는 쪽 몫이다.
 */
export function formatPercentPointDelta(value: string): string {
  const { negative, digits } = roundDecimal(value, 3);
  const zero = !/[1-9]/.test(digits);
  return `${zero ? '' : negative ? MINUS : '+'}${groupDigits(digits)}%p`;
}

/**
 * 값이 아닌 비율(참여 비율·낙찰 비율·하한 위 비율)의 %: 정수이고 10% 아래만 소수 하나다. "45.3" → "45%", "1.63" → "1.6%".
 * 기초금액 대비 값의 %(소수 셋)와 뜻이 달라 꼴도 다르게 둔다(screen-system §9.3). 받는 값은 백분율 십진 문자열이다.
 */
export function formatSharePercent(percent: string): string {
  // 10% 아래인지는 소수 하나로 반올림한 뒤에 본다 — 9.96은 "10.0%"가 아니라 "10%"이고 9.94는 "9.9%"다.
  const one = roundDecimal(percent, 1);
  const small = BigInt(one.digits.replace('.', '')) < BigInt(100);
  const { negative, digits } = small ? one : roundDecimal(percent, 0);
  return `${negative ? MINUS : ''}${groupDigits(digits)}%`;
}

/** 굴러가는 숫자 부품(`shared/ui/flow-number`)에 값 하나를 넘길 때의 뜻이다. 글자는 위 표기 함수가 그대로 낸다. */
export type FlowNumberKind =
  | { readonly kind: 'count'; readonly unit: string }
  | { readonly kind: 'won' }
  | { readonly kind: 'value-percent' };

export function formatFlowNumber(value: `${number}` | number, kind: FlowNumberKind): string {
  switch (kind.kind) {
    case 'count':
      return formatCount(Number(value), kind.unit);
    case 'won':
      return formatWon(String(value));
    case 'value-percent':
      return formatValuePercent(String(value));
  }
}

/** 글 속의 숫자 하나다. 굴러가는 숫자 부품은 브라우저의 숫자 표기(Intl)로 자리를 나누므로, 이미 맞춘 글자와 같은 글자가 나오는 옵션을 함께 준다. */
export interface NumberRun {
  readonly kind: 'number';
  /**
   * 앞 글의 같은 숫자를 찾는 이름이다. 바로 앞말과 뒤에 붙은 단위로 정한다. `2시간 5분`이 `59분`이 되어도 분끼리 이어지고, `하한 위 7건`이 `낙찰 5건,
   * 하한 위 22건`이 되면 7은 낙찰이 아니라 하한 위로 이어진다.
   */
  readonly key: string;
  /** 부호와 단위까지 붙은 글자다(`8,319만`). `body`는 거기서 단위를 뺀 글자다(`8,319`). */
  readonly text: string;
  readonly body: string;
  readonly value: `${number}`;
  readonly prefix: string;
  readonly suffix: string;
  readonly format: {
    readonly useGrouping: boolean;
    readonly minimumIntegerDigits: number;
    readonly minimumFractionDigits: number;
    readonly maximumFractionDigits: number;
  };
}
export type FlowRun = NumberRun | { readonly kind: 'text'; readonly text: string };

/** 부호, 쉼표를 넣은 정수, 소수, 그리고 띄지 않고 이어진 단위다. 시각의 `:`과 문장부호는 단위가 아니다. */
const NUMBER_RUN = /([+\u2212]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?([^\s\d,.:;()~/+\u2212-]*)/gu;

/** 앞말의 앞뒤 빈칸과 문장부호다. */
const LABEL_EDGE = /^[\s,.:;()~/]+|[\s,.:;()~/]+$/gu;

/**
 * 다 맞춘 글을 숫자와 그 사이 글로 나눈다: `1억 8,319만 원` → `1억`, ` `, `8,319만`, ` 원`. 순서대로 이으면 처음 글과 같다. 숫자의 꼴은 이미 위
 * 함수들이 정했으므로 여기서는 다시 맞추지 않고 글자를 읽기만 한다.
 */
export function flowRuns(text: string): readonly FlowRun[] {
  const runs: FlowRun[] = [];
  const seen = new Map<string, number>();
  let end = 0;
  for (const match of text.matchAll(NUMBER_RUN)) {
    const [run, prefix = '', whole = '', fraction = '', suffix = ''] = match;
    const before = text.slice(end, match.index);
    if (before !== '') runs.push({ kind: 'text', text: before });
    end = match.index + run.length;
    const name = `${before.replace(LABEL_EDGE, '')}/${suffix}`;
    const nth = seen.get(name) ?? 0;
    seen.set(name, nth + 1);
    const digits = whole.replaceAll(',', '');
    const decimals = Math.max(0, fraction.length - 1);
    runs.push({
      kind: 'number',
      key: `${name}/${nth}`,
      text: run,
      body: run.slice(0, run.length - suffix.length),
      value: `${digits}${fraction}` as `${number}`,
      prefix,
      suffix,
      format: {
        useGrouping: whole.includes(',') || digits.length <= 3,
        minimumIntegerDigits: digits.startsWith('0') ? digits.length : 1,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }
    });
  }
  if (end < text.length) runs.push({ kind: 'text', text: text.slice(end) });
  return runs;
}

/** 남은 시간이 이보다 짧으면 호박색으로 보인다(부품판 `--soon`). 색은 화면이 고르고 경계는 여기 하나다. */
const SOON_MINUTES = 30;

function wholeMinutes(left: Temporal.Duration): number {
  return Math.max(0, Math.floor(left.total({ unit: 'minutes' })));
}

/** 마감까지 남은 시간이다. 확장 패널도 같은 글을 쓰므로 규칙은 `@eatbid/state-words`의 `timeLeftText`가 갖는다. */
export { timeLeftText as formatTimeLeft } from '@eatbid/state-words';

/** 남은 시간이 30분 안인지(호박색으로 보일 자리). */
export function isTimeLeftSoon(left: Temporal.Duration): boolean {
  return wholeMinutes(left) < SOON_MINUTES;
}
