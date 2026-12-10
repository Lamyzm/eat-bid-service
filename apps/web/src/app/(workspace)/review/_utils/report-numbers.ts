/**
 * @module 책임: 성적 화면이 장부 줄에서 세는 숫자 — 두 줄의 낙찰 수와 낙찰 금액 합, 이용권 전 값으로 따로 센 낙찰, 하한 위 비율·낙찰 비율과 그
 * 분모 — 를 한 규칙으로 만든다. 위 석 달 칸과 달별 줄이 같은 함수로 세야 달 줄을 더한 값이 위 칸과 같다.
 *
 * 낙찰 수의 줄은 결과 화면 띠와 같은 비교 줄(`comparedRows`)이다. 금액은 계약이 준 원 금액 문자열을 Number 없이 더하고(AGENTS 15),
 * 비율은 정수 연산의 보통 반올림 하나로 소수 첫째까지 낸다 — 반올림 방식이 칸마다 다르면 같은 분수가 다른 %로 보인다.
 */
import type { LedgerScoreRow } from '@/entities/auction-ledger/utils/ledger-result';

import { comparedRows } from '@/entities/auction-ledger/utils/ledger-score';
import {
  beforePassStateOf,
  eatbidStateOf,
  ownStateOf
} from '@/entities/auction-ledger/utils/ledger-result';
import { ratioOf, type Ratio } from '@/entities/auction-ledger/utils/ledger-ratio';
import { sumAtScale } from '@/shared/lib/decimal-sum';
import { formatManWon, formatWon } from '@/shared/lib/number-format';

/** 원 금액 문자열의 소수 자리다(계약 moneyWire는 소수 둘째까지). */
const MONEY_SCALE = 2;
/** 만 원을 소수 둘째 정수 단위로 적은 값이다. */
const TEN_THOUSAND_UNITS = BigInt(1_000_000);

// 비율 규칙은 심화 분석과 함께 쓴다(#313). 이 화면의 옛 import 자리를 지키려고 다시 내보낸다.
export { ratioOf, type Ratio };

export interface WinTally {
  readonly count: number;
  /** "1,284만 원" 꼴이다. 낙찰 줄 가운데 금액을 모르는 줄이 있으면 null(모름)이다. */
  readonly amountText: string | null;
}

export interface FloorTally {
  /** 하한 위 비율: 하한 위·하한미달로 갈린 공고 중 하한 위(낙찰 포함)다. */
  readonly above: Ratio;
  readonly below: number;
  /** 낙찰 비율: 하한 위 공고 중 낙찰이다. */
  readonly won: Ratio;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
}

/** 원 금액 문자열들의 합을 "1,284만 원" 꼴로 낸다. 하나라도 모르면 null이다. 다시 계산한 성적(#444)도 같은 꼴로 센다. */
export function amountText(amounts: readonly (string | null)[]): string | null {
  if (amounts.some((amount) => amount === null)) return null;
  const units = sumAtScale(amounts as readonly string[], MONEY_SCALE);
  if (units === BigInt(0)) return formatWon('0');
  // 만 원 아래는 보통 반올림한다(절반이면 올림).
  return formatManWon((units + TEN_THOUSAND_UNITS / BigInt(2)) / TEN_THOUSAND_UNITS);
}

/**
 * 내 값의 낙찰 수와 금액이다. 결과 화면 띠와 같은 비교 줄에서 센다. 기간 안에 eatbid 값이 하나도 없으면 띠가 낙찰로 끝난 공고 전체로
 * 세므로(#438), 그때는 부르는 쪽이 그 줄(`awardedRows`)을 `pick`으로 넘긴다.
 */
export function mineTally(
  rows: readonly LedgerScoreRow[],
  pick: (rows: readonly LedgerScoreRow[]) => LedgerScoreRow[] = comparedRows
): WinTally {
  const won = pick(rows).filter((row) => row.own?.won === true);
  return {
    count: won.length,
    amountText: amountText(won.map((row) => row.own?.value?.amount.amount ?? null))
  };
}

/** eatbid 값의 낙찰 수와 금액이다. 금액은 eatbid 값으로 넣었을 때의 금액이다. */
export function oursTally(rows: readonly LedgerScoreRow[]): WinTally {
  const won = comparedRows(rows).filter((row) => eatbidStateOf(row) === 'won');
  return {
    count: won.length,
    amountText: amountText(
      won.map((row) => (row.eatbid.state === 'value' ? row.eatbid.value.amount.amount : null))
    )
  };
}

export interface BeforePassTally {
  /** 같은 줄(넣었고 이용권 전 값이 있고 낙찰로 끝난 공고)에서 센 내 값이다. */
  readonly mine: WinTally;
  /** 이용권 전 값을 넣었다면의 낙찰 수와 그 값의 금액이다. */
  readonly ours: WinTally;
}

/**
 * 입금 확인 전 줄을 이용권 전 값으로 견준다(#394). 실제 받은 값이 아니라 eatbid 값 합계(`oursTally`)에 넣지 않고 따로 센다. 내 값도 같은
 * 줄에서 다시 센다 — 입금 확인 전 달은 비교 줄(`comparedRows`)이 비어 내 값 낙찰이 0으로 세어지기 때문이다. 견줄 줄이 없으면 null이다.
 */
export function beforePassTally(rows: readonly LedgerScoreRow[]): BeforePassTally | null {
  const compared = rows.filter(
    (row) =>
      row.own !== null &&
      row.eatbid.state !== 'value' &&
      row.beforePass !== null &&
      row.beforePass !== undefined &&
      row.outcome.state === 'awarded'
  );
  if (compared.length === 0) return null;
  const mineWon = compared.filter((row) => row.own?.won === true);
  const oursWon = compared.filter((row) => beforePassStateOf(row) === 'won');
  return {
    mine: {
      count: mineWon.length,
      amountText: amountText(mineWon.map((row) => row.own?.value?.amount.amount ?? null))
    },
    ours: {
      count: oursWon.length,
      amountText: amountText(oursWon.map((row) => row.beforePass?.value.amount.amount ?? null))
    }
  };
}

/** 내 값이 하한 위로 들어간 비율과 그중 딴 비율이다. 유찰·결과 모름은 분모에서 빼고 뺀 수를 따로 센다. */
export function floorTally(rows: readonly LedgerScoreRow[]): FloorTally {
  const states = rows.map(ownStateOf);
  const count = (state: string) => states.filter((value) => value === state).length;
  const won = count('won');
  const above = won + count('above');
  const below = count('below');
  return {
    above: ratioOf(above, above + below),
    below,
    won: ratioOf(won, above),
    failedExcluded: count('failed'),
    unknownExcluded: count('unknown')
  };
}
