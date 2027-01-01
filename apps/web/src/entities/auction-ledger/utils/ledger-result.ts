/**
 * @module 책임: 장부 한 줄을 결과 화면의 상태 다섯(낙찰·하한 위·하한미달·유찰·결과 모름)으로 가르는 규칙 — 내 값과 eatbid 값
 * 칸에 같은 규칙 — 과 기초금액 대비 % 문자열의 정확한 비교·차이·표시 자리 맞춤을 소유한다.
 *
 * 결과 화면의 띠·사업장 칸·공고 줄과 공고 상세의 사업장 값 칸이 모두 이 규칙으로 센다. 칸마다 따로 세면 위 숫자와 아래 줄 수가 어긋나고,
 * 같은 공고가 두 화면에서 다른 상태로 보인다(#310·#314 인수 기준).
 * 값은 계약이 준 십진 문자열(소수 넷째)이라 Number를 거치지 않고 정수 단위로 비교한다(AGENTS 15).
 */
import type {
  AuctionLedgerRowWire,
  AuctionLedgerValueWire,
  ResultAuctionRowWire
} from '@eatbid/contracts/api/v1/me';

/**
 * 판정과 셈이 읽는 칸만 남긴 장부 줄이다. 운영자 업체 장부 줄(#403)은 사업장 id가 없고 값 칸에 값 종류가 더 붙지만 같은 셈을 지나야
 * 같은 공고가 두 화면에서 같은 상태가 된다. 그래서 줄 꼴을 좁혀 받는다.
 */
export interface LedgerScoreRow {
  readonly openedMonth: AuctionLedgerRowWire['openedMonth'];
  readonly floor: AuctionLedgerRowWire['floor'];
  readonly outcome: AuctionLedgerRowWire['outcome'];
  readonly own: AuctionLedgerRowWire['own'];
  readonly eatbid:
    | {
        readonly state: 'value';
        readonly value: AuctionLedgerValueWire;
        /**
         * 다시 계산한 값(`replay`, PDR-0034)에서 옮긴 줄이면 서버 재생이 판정한 낙찰 여부다. 있으면 아래 낙찰 값 비교 대신 이것을 쓴다 —
         * 재생은 이 업체 줄을 빼고 다른 업체 투찰과 실제 예정가격으로 다시 굴렸으므로 장부의 낙찰 값보다 정확하다.
         */
        readonly won?: boolean;
        /** 다시 계산한 값이 그 모델을 고르거나 학습할 때 본 달의 값이다(표본 안). */
        readonly inSample?: boolean;
      }
    | { readonly state: 'none'; readonly reason: 'outside-pass' | 'not-computed' };
  readonly beforePass?: AuctionLedgerRowWire['beforePass'];
}

/** 칸을 늘어놓는 순서다. 사업장 칸과 상태 칩이 같은 순서를 쓴다. */
export const RESULT_STATES = ['won', 'above', 'below', 'failed', 'unknown'] as const;

export type ResultState = (typeof RESULT_STATES)[number];

/** 장부 값의 소수 자리다. 계약의 기초금액 대비 %는 소수 넷째까지다. */
const SCALE = 4;

/** 화면에 보이는 % 자리다. 넣을 공고·확장과 같은 소수 셋째다(ADR 0074). */
const SHOWN_SCALE = 3;

function units(text: string): bigint {
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  const value = BigInt(whole + fraction.padEnd(SCALE, '0').slice(0, SCALE));
  return negative ? -value : value;
}

/** 소수 넷째 정수 단위를 소수 셋째로 반올림해 글로 만든다(절댓값 기준 반올림). */
function shownText(value: bigint): string {
  const negative = value < BigInt(0);
  const absolute = negative ? -value : value;
  const rounded = (absolute + BigInt(5)) / BigInt(10);
  const digits = rounded.toString().padStart(SHOWN_SCALE + 1, '0');
  const text = `${digits.slice(0, -SHOWN_SCALE)}.${digits.slice(-SHOWN_SCALE)}`;
  return negative && rounded !== BigInt(0) ? `-${text}` : text;
}

/** 기초금액 대비 % 값을 화면 자리(소수 셋째)로 맞춘다. "89.6045" → "89.605". */
export function shownRate(rate: string): string {
  return shownText(units(rate));
}

/**
 * 결과 공고의 한 사업장이 넣은 값이 하한미달인가다. 서버의 판정을 쓴다. 하한에 몇 원 모자란 값은 %가 하한과 같아, %로 견주면 하한 이상이 된다. 유찰된 공고는
 * 서버가 유찰이라고만 답하므로 %로 견준다.
 */
export function isBidBelowFloor(
  { result, value }: Pick<ResultAuctionRowWire['mine'][number], 'result' | 'value'>,
  floor: ResultAuctionRowWire['floor']
): boolean {
  if (result !== 'failed') return result === 'below-floor';
  return value !== null && floor !== null && units(value.rate.value) < units(floor.rate.value);
}

/** 이 사업장이 넣은 값의 결과다. 넣지 않은 공고면 null이다. */
export function ownStateOf(row: LedgerScoreRow): ResultState | null {
  if (row.own === null) return null;
  if (row.outcome.state === 'failed') return 'failed';
  if (row.outcome.state === 'undetermined') return 'unknown';
  if (row.own.won) return 'won';
  if (row.own.belowFloor === true) return 'below';
  // 하한율을 몰라 하한 위·아래를 모르는데 낙찰은 아니면 어느 칸에도 단정하지 않는다(AGENTS 3).
  return row.own.belowFloor === false ? 'above' : 'unknown';
}

/**
 * eatbid 값을 넣었다면의 결과다. 값이 없으면 null이다.
 *
 * 하한보다 낮으면 하한미달, 낙찰 값보다 낮으면 낙찰이다. 낙찰 값과 같으면 그 낙찰이 내 업체 것일 때만 낙찰로 센다 — 남의 값과
 * 같으면 eaT 추첨이 가르므로 딴 것으로 세지 않는다. 낙찰 값보다 높은 값은, 내 값이 낙찰이었던 공고라면 그다음 업체를 이겼을 수도
 * 있지만 장부에 그 값이 없으므로 하한 위로만 센다. eatbid 값의 낙찰 수는 그만큼 적게 세어질 수 있고 많게 세어지지는 않는다.
 */
export function eatbidStateOf(row: LedgerScoreRow): ResultState | null {
  return row.eatbid.state === 'value'
    ? valueStateOf(row, row.eatbid.value.rate.value, row.eatbid.won)
    : null;
}

function valueStateOf(row: LedgerScoreRow, rate: string, replayWon?: boolean): ResultState {
  if (row.outcome.state === 'failed') return 'failed';
  if (row.outcome.state === 'undetermined' || row.floor === null) return 'unknown';
  const value = units(rate);
  if (value < units(row.floor.rate.value)) return 'below';
  if (replayWon !== undefined) return replayWon ? 'won' : 'above';
  const winning = row.outcome.winning;
  if (winning === null) return 'unknown';
  const winningUnits = units(winning.rate.value);
  if (value < winningUnits) return 'won';
  if (value === winningUnits && row.own?.won === true) return 'won';
  return 'above';
}

/**
 * 내 값과 낙찰 값의 차이(%p, 소수 셋째)다. 하한 위였지만 지지 않은 줄에만 낸다 — 하한미달 줄은 이미 실격이라 낙찰과의
 * 거리를 적으면 "얼마나 모자랐나"로 읽힌다(기획서 §4).
 */
export function gapToWinning(row: LedgerScoreRow): string | null {
  if (ownStateOf(row) !== 'above' || row.outcome.state !== 'awarded') return null;
  const own = row.own?.value;
  const winning = row.outcome.winning;
  if (own === null || own === undefined || winning === null) return null;
  return shownText(units(own.rate.value) - units(winning.rate.value));
}

/** 사업장 하나의 장부 줄이다. 이름은 eaT 명단에서 관측한 업체명이고, 관측되지 않았으면 등록 순번으로 부른다. */
export interface BusinessLedger {
  readonly businessId: string;
  readonly name: string;
  readonly rows: readonly AuctionLedgerRowWire[];
}
