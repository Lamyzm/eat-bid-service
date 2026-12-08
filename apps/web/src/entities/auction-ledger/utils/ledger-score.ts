/**
 * @module 책임: 결과 화면 위 "최근 3개월 성적" 띠와 공고 상세 근거 줄이 함께 쓰는 숫자(사업장마다 내 값 낙찰·eatbid 값 낙찰·그 분모와
 * 뺀 줄)와 결론 표지를 한 번에 계산한다. 표지는 같은 숫자에서만 나오므로 큰 결론과 아래 숫자가 어긋날 수 없다.
 *
 * 비교의 분모는 eatbid 값이 있던 공고 중 낙찰로 끝난 것이다. 값이 없던 공고(이용권 밖·계산 안 됨)까지 넣으면 eatbid 쪽은 넣지도 않은
 * 공고에서 진 것으로 세어진다. 유찰·결과 모름은 둘 다 딸 수 없던 공고라 빼고, 뺀 수를 함께 보인다(ui-words `유찰 N건 제외`).
 *
 * 결론 기준은 기획서 §1이다 — 계산된 달이 6달보다 적으면 `아직 모름`, 그 밖에는 두 낙찰 수를 견준다. 기획서의 내부 조건(아무렇게나
 * 넣었을 때의 기대)은 장부에 없어 여기서 쓰지 않는다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { eatbidStateOf } from './ledger-result';

const SCORE_MONTHS = 3;
/** 성적을 셀 장부 창의 달 수다. 계산된 달 수를 세야 해서 3개월보다 길게 읽는다. 결과 화면의 장부 창과 같다. */
const WINDOW_MONTHS = 12;
const MIN_COMPUTED_MONTHS = 6;

export type Verdict =
  | { readonly kind: 'eatbid-better' }
  | { readonly kind: 'mine-better' }
  | { readonly kind: 'same' }
  | { readonly kind: 'not-yet'; readonly notices: number };

export interface BusinessScore {
  readonly businessId: string;
  readonly name: string;
  /** 견준 공고 수(분모)다. */
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
  readonly verdict: Verdict;
}

export interface ScoreView {
  /** "9~11월" 꼴이다. */
  readonly rangeText: string;
  /** "12월" 꼴이다. 진행 중인 달이다. */
  readonly currentText: string;
  readonly businesses: readonly BusinessScore[];
}

export function verdictOf(input: {
  readonly computedMonths: number;
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
}): Verdict {
  if (input.computedMonths < MIN_COMPUTED_MONTHS)
    return { kind: 'not-yet', notices: input.compared };
  if (input.ours > input.mine) return { kind: 'eatbid-better' };
  if (input.mine > input.ours) return { kind: 'mine-better' };
  return { kind: 'same' };
}

function scoreOf(
  business: { readonly businessId: string; readonly name: string },
  rows: readonly AuctionLedgerRowWire[],
  months: ReadonlySet<string>,
  current: string
): BusinessScore {
  const inWindow = rows.filter((row) => row.own !== null && months.has(row.openedMonth));
  const valued = inWindow.filter((row) => row.eatbid.state === 'value');
  const compared = valued.filter((row) => row.outcome.state === 'awarded');
  const mine = compared.filter((row) => row.own?.won === true).length;
  const ours = compared.filter((row) => eatbidStateOf(row) === 'won').length;
  const computedMonths = new Set(
    rows
      .filter((row) => row.eatbid.state === 'value' && row.openedMonth < current)
      .map((row) => row.openedMonth)
  ).size;
  return {
    businessId: business.businessId,
    name: business.name,
    compared: compared.length,
    mine,
    ours,
    failedExcluded: valued.filter((row) => row.outcome.state === 'failed').length,
    unknownExcluded: valued.filter((row) => row.outcome.state === 'undetermined').length,
    verdict: verdictOf({ computedMonths, compared: compared.length, mine, ours })
  };
}

/** 오늘이 든 달은 진행 중이라 빼고, 그 앞 세 달을 센다. */
export function presentScore(
  businesses: readonly {
    readonly businessId: string;
    readonly name: string;
    readonly rows: readonly AuctionLedgerRowWire[];
  }[],
  today: string
): ScoreView {
  const current = Temporal.PlainDate.from(today).toPlainYearMonth();
  const window = Array.from({ length: SCORE_MONTHS }, (_unused, index) =>
    current.subtract({ months: SCORE_MONTHS - index })
  );
  const first = window[0] ?? current;
  const last = window[window.length - 1] ?? current;
  const months = new Set(window.map((month) => month.toString()));
  return {
    rangeText: `${first.month}~${last.month}월`,
    currentText: `${current.month}월`,
    businesses: businesses.map((business) =>
      scoreOf(business, business.rows, months, current.toString())
    )
  };
}

/** 성적을 세려고 읽을 개찰 KST 달 창이다. 오늘이 든 달까지 12달이다. */
export function scoreLedgerWindow(today: string): {
  readonly fromMonth: string;
  readonly throughMonth: string;
} {
  const month = Temporal.PlainDate.from(today).toPlainYearMonth();
  return {
    fromMonth: month.subtract({ months: WINDOW_MONTHS - 1 }).toString(),
    throughMonth: month.toString()
  };
}
