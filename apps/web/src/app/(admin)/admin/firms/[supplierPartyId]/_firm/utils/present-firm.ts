/**
 * @module 책임: 업체 한 곳 화면의 글 — 업체 이름·지역, `우리 고객` 한 줄, `영업 안 함` 지금 값과 바꾼 기록, 지도 검색 링크, 장부 표 줄 — 과
 * `영업 안 함` 판·장부 표가 그릴 갈래를 운영 판 응답과 업체 장부에서 만든다(admin-ia spec §1.4, README §5.4, #712·#873).
 */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorFirmCustomer,
  OperatorFirmDeclineChange,
  OperatorFirmLedgerRead,
  OperatorFirmLedgerRowWire,
  OperatorFirmLedgerV1Response
} from '@/api/operator';
import { ownStateOf } from '@/entities/auction-ledger/utils/ledger-result';
import { STATE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';
import { formatValuePercent } from '@/shared/lib/number-format';

import {
  customerName,
  STANDING_TEXT
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { expiresOnOf, kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import { dateText, momentText } from '@/app/(admin)/admin/_utils/operator-text';

/** 장부 표에 늘어놓는 줄 수다. 나머지는 `성적 보기`가 12달 전체로 보인다. */
export const LEDGER_ROW_LIMIT = 30;

/**
 * eaT 참가제한지역 이름 `경남/김해시`를 시군구 `김해시`로, 시도 전체 `경남/전체`를 `경남`으로 줄인다. 지도 검색 링크와 머리에 쓴다 — 좁은
 * 자리라 시군구만 쓴다(spec §1.1).
 */
export function regionShort(region: string | null): string | null {
  if (region === null) return null;
  const [sido, rest] = region.split('/', 2);
  // 옛 관측 이름은 `/` 없이 `경상남도 전체`로 온다. 시도 전체면 시도만 남긴다.
  if (rest === undefined || rest === '') return region.replace(/\s+전체$/u, '');
  return rest === '전체' ? (sido ?? region) : rest;
}

export interface MapSearch {
  /** 링크 글 `해들푸드 · 김해시`다. */
  readonly text: string;
  readonly href: string;
}

/**
 * 운영자가 공개된 사업장 정보에서 번호를 찾아 적도록 지도 검색을 새 창으로 연다. 상호가 없으면 찾을 말이 없어 링크를 두지 않는다.
 * 지역을 모르면 상호만으로 찾는다.
 */
export function mapSearchOf(label: string | null, region: string | null): MapSearch | null {
  if (label === null) return null;
  const area = regionShort(region);
  const words = area === null ? [label] : [label, area];
  return {
    text: words.join(' · '),
    href: `${NAVER_MAP_SEARCH_BASE}${encodeURIComponent(words.join(' '))}`
  };
}

export type DeclineStanding =
  | { readonly kind: 'off' }
  | { readonly kind: 'on'; readonly reason: string; readonly since: string };

/** 바꾼 기록은 최근 순이라 첫 줄이 지금 값이다. 줄이 없으면 켠 적이 없다. */
export function declineStanding(changes: readonly OperatorFirmDeclineChange[]): DeclineStanding {
  const [latest] = changes;
  if (latest === undefined || !latest.declined) return { kind: 'off' };
  return { kind: 'on', reason: latest.reason, since: latest.changedAt };
}

/**
 * 판이 지금 무엇을 보이는지다. 켜짐은 끄기 단추와 사유 줄, 꺼짐은 켜기 단추, 사유 적는 중은 머리 단추 없이 사유 폼이다. 켜진 동안에는
 * 사유 칸이 열려 있었어도 켜짐이 이긴다 — 다른 창에서 켠 판이 들어와도 켜진 동안에는 폼을 그리지 않는다.
 */
export type DeclinePanelMode =
  | Extract<DeclineStanding, { kind: 'on' }>
  | { readonly kind: 'off' }
  | { readonly kind: 'writing' };

export function declinePanelMode(standing: DeclineStanding, writing: boolean): DeclinePanelMode {
  if (standing.kind === 'on') return standing;
  return writing ? { kind: 'writing' } : { kind: 'off' };
}

/** 바꾼 기록 한 줄 `12-10 14:20 켬 · 거래처가 정해져 있음` / `12-11 09:02 끔`. */
export function declineChangeText(
  change: OperatorFirmDeclineChange,
  today: Temporal.PlainDate
): string {
  const at = momentText(change.changedAt, today);
  return change.declined ? `${at} 켬 · ${change.reason}` : `${at} 끔`;
}

export interface OurCustomerLine {
  readonly workspaceId: string;
  readonly name: string;
  readonly standing: string;
  /** `만료일 2027-03-08`이다. 새 고객은 기간이 없어 null이다. */
  readonly expiry: string | null;
}

/** `해들푸드 · 고객 12 · 이용 중 · 만료일 2027-03-08`(spec §1.4). 만료일은 기간 끝 − 1일(KST)이다. */
export function ourCustomerLine(customer: OperatorFirmCustomer): OurCustomerLine {
  return {
    workspaceId: customer.workspaceId,
    name: customerName(customer),
    standing: STANDING_TEXT[customer.standing],
    expiry: customer.endsAt === null ? null : `만료일 ${expiresOnOf(customer.endsAt).toString()}`
  };
}

export interface LedgerLine {
  readonly key: string;
  readonly opened: string;
  readonly organization: string;
  readonly title: string;
  readonly bidNo: string | null;
  /** 넣은 값 `88.412%`다. 예정가격을 몰라 %로 옮기지 못했으면 `–`다. */
  readonly own: string;
  /** 낙찰 값 `88.405%`다. 유찰·결과 모름·예정가격 모름이면 `–`다. */
  readonly winning: string;
  readonly result: string;
}

function rateText(rate: string | undefined): string {
  return rate === undefined ? '–' : formatValuePercent(rate);
}

/**
 * 장부 표가 그릴 갈래다. 권한 없음·없는 업체도 읽지 못함과 같이 그린다 — 운영 판은 이미 섰고, 장부만 비는 까닭을 운영자가 가를 일이
 * 없다. 넣은 공고가 없는 것은 실패가 아니므로 기간과 0건을 머리에 단다.
 */
export type LedgerView =
  | { readonly kind: 'failed' }
  | { readonly kind: 'empty'; readonly response: OperatorFirmLedgerV1Response }
  | {
      readonly kind: 'lines';
      readonly response: OperatorFirmLedgerV1Response;
      readonly lines: readonly LedgerLine[];
    };

export function ledgerView(
  ledger: OperatorFirmLedgerRead | null,
  today: Temporal.PlainDate
): LedgerView {
  if (ledger?.kind !== 'ledger') return { kind: 'failed' };
  const { response } = ledger;
  const lines = ledgerLines(response.rows, today);
  if (lines.length === 0) return { kind: 'empty', response };
  return { kind: 'lines', response, lines };
}

/** 최근 개찰 순으로 `LEDGER_ROW_LIMIT`줄이다. 결과 낱말은 성적 화면과 같은 판정(`ownStateOf`)에서 온다. */
export function ledgerLines(
  rows: readonly OperatorFirmLedgerRowWire[],
  today: Temporal.PlainDate
): readonly LedgerLine[] {
  return rows
    .toSorted((left, right) => Temporal.Instant.compare(right.openedAt, left.openedAt))
    .slice(0, LEDGER_ROW_LIMIT)
    .map((row) => {
      const state = ownStateOf(row);
      return {
        key: row.auctionId,
        opened: dateText(kstDateOfText(row.openedAt), today),
        organization: row.organization.label ?? '기관 모름',
        title: row.title ?? '공고명 모름',
        bidNo: row.displayBidNo,
        own: rateText(row.own.value?.rate.value),
        winning: rateText(
          row.outcome.state === 'awarded' ? row.outcome.winning?.rate.value : undefined
        ),
        result: state === null ? '–' : STATE_WORD[state]
      };
    });
}
