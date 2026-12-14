/**
 * @module 책임: 서버가 사업장마다 고른 값 칸(`BidBoardValueCell`) 하나를 화면 값 칸 표시 모델로 옮긴다 — 갈래는 서버 union과 1:1이고,
 * 화면이 갈래를 더하거나 합치지 않는다(07 §7.2 E1).
 */
import type {
  BidBoardNationalReasonWire,
  BidBoardValueCellWire
} from '@eatbid/contracts/api/v1/me';
import { CUSTOMER_STATES, type StateText } from '@eatbid/state-words';

import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

/** `전국 값` 표지다. 까닭을 받지 못했으면(서버 null) 표지만 두고 글을 지어내지 않는다(AGENTS 3). */
export interface NationalValueView {
  readonly label: string;
  readonly reason: string | null;
}

/**
 * 값 칸 표시 모델이다. `value`의 숫자는 기초금액 대비 % 소수 셋으로 꼴을 맞춘 글이고 단위는 따로 둔다(ADR 0074).
 * `not-offered`(하한 88% 공고처럼 값을 내지 않는 공고)는 `–`만 보이고 까닭은 숨은 글로만 둔다(PDR-0031 결정 10).
 * 값을 받지 않는 사업장(`not-receiving`·`out-of-area`)은 `–`이고 까닭은 마우스 팁과 숨은 글로만 읽힌다(12-14 결정 3).
 * 값이 안 뜨는 까닭 글은 모두 상태 사전의 글이다(ui-words §3) — 여기서 새 까닭 문장을 짓지 않는다.
 */
export type BidValueCellView =
  | {
      readonly kind: 'value';
      readonly number: string;
      readonly unit: '%';
      readonly national: NationalValueView | null;
    }
  | { readonly kind: 'not-computed'; readonly text: string }
  | { readonly kind: 'no-pass'; readonly text: string }
  | { readonly kind: 'not-offered'; readonly reason: string }
  | { readonly kind: 'not-receiving'; readonly reason: string }
  | { readonly kind: 'out-of-area'; readonly reason: string };

export const NATIONAL_VALUE_LABEL = '전국 값';

/** 사전에서 사실을 받지 않는 고정 글을 꺼낸다. 이 글들이 사실을 받는 꼴로 바뀌면 빈 글이 되어 이 파일 시험이 깨진다. */
function words(text: StateText<never> | undefined): string {
  return typeof text === 'string' ? text : '';
}

const NOT_COMPUTED = words(CUSTOMER_STATES['value.not-yet'].label);
const NO_PASS = words(CUSTOMER_STATES['value.pass-waiting'].label);
const NOT_OFFERED = words(CUSTOMER_STATES['value.not-offered'].title);
// 넣을 지역을 아직 정하지 않은 사업장은 운영자가 지역을 정해 줄 때까지 확인 중인 사업장이다(사전 `business.checking`).
// 서버가 까닭 갈래를 넓히면 이 표의 열쇠가 모자라 typecheck가 깨지고, 새 까닭을 사전 글과 짝짓게 한다.
const NOT_RECEIVING_REASON: Record<
  Extract<BidBoardValueCellWire, { state: 'not-receiving' }>['reason'],
  string
> = { 'area-unset': words(CUSTOMER_STATES['business.checking'].title) };

function nationalReasonText(reason: BidBoardNationalReasonWire): string {
  switch (reason.reason) {
    case 'few-bids':
      // 업체로 아직 이어지지 않은 번호는 0건으로 온다. `0건`보다 `없음`이 사장님이 읽는 말이다.
      return reason.bidCount === 0 ? '넣은 기록 없음' : `넣은 기록 ${formatCount(reason.bidCount)}`;
    case 'first-item':
      return '이 품목 첫 공고';
  }
}

export function presentBidValue(cell: BidBoardValueCellWire): BidValueCellView {
  switch (cell.state) {
    case 'value': {
      const percent = formatValuePercent(cell.position.baseRelativeRate.value);
      return {
        kind: 'value',
        number: percent.slice(0, -1),
        unit: '%',
        // 표지는 실제로 전국 규칙 값을 고른 칸에만 붙는다. 까닭만 있고 방법이 다르면 서버 계약 위반이라 표지를 지어내지 않는다.
        national:
          cell.method === 'national-rule'
            ? {
                label: NATIONAL_VALUE_LABEL,
                reason:
                  cell.nationalReason === null ? null : nationalReasonText(cell.nationalReason)
              }
            : null
      };
    }
    case 'not-computed':
      return { kind: 'not-computed', text: NOT_COMPUTED };
    case 'no-pass':
      return { kind: 'no-pass', text: NO_PASS };
    case 'not-offered':
      return { kind: 'not-offered', reason: NOT_OFFERED };
    case 'not-receiving':
      return { kind: 'not-receiving', reason: NOT_RECEIVING_REASON[cell.reason] };
    case 'out-of-area':
      // 이 공고의 참가 지역에 넣지 않는 사업장이라 이 공고에는 값을 드리지 않는다. 화면 조각은 이 칸을 줄에서 접는다.
      return { kind: 'out-of-area', reason: NOT_OFFERED };
  }
}

/** 값을 받지 않는 칸인가다. 줄에서 `값 안 받는 곳 N곳`으로 접을 칸을 가르는 기준이 여기 하나다. */
export function isNotReceiving(view: BidValueCellView): boolean {
  return view.kind === 'not-receiving' || view.kind === 'out-of-area';
}

/** 접은 줄 글 `값 안 받는 곳 N곳`이다. 받지 않는 칸이 없으면 null이라 줄을 그리지 않는다. */
export function notReceivingLabel(count: number): string | null {
  return count === 0 ? null : `값 안 받는 곳 ${formatCount(count, '곳')}`;
}
