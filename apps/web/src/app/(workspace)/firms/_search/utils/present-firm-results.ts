/**
 * @module 책임: 업체 찾기 한 쪽 응답을 표 줄(업체 실명·자주 넣은 학교·지난 1년 넣은 공고·낙찰·마지막 투찰)과 묶음(이름 같은 업체 / 나머지)·요약
 * 글로 바꾼다(#1005). 순서는 서버가 정한 그대로다.
 */
import type { FirmSearchV1Response } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import {
  buildFirmRoute,
  buildFirmSearchRoute,
  type FirmRoute,
  type FirmSearchRoute
} from '@/routing/firm';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

type Ready = Extract<FirmSearchV1Response, { state: 'ready' }>;

export interface FirmResultRowView {
  readonly key: string;
  readonly href: FirmRoute;
  readonly name: string;
  /** 자주 넣은 학교 하나다. 지난 1년 넣은 공고가 없으면 null이다. */
  readonly school: string | null;
  readonly auctionText: string;
  readonly wonText: string;
  readonly lastBidText: string;
}

export interface FirmResultGroupView {
  readonly key: 'same-name' | 'others';
  /** 묶음 머리 글이다. 이름 같은 업체가 없으면 묶음이 하나라 머리를 두지 않는다. */
  readonly title: string | null;
  readonly rows: readonly FirmResultRowView[];
}

export interface FirmResultsView {
  /** 찾은 업체 수(천 단위 쉼표)다. 단위 `곳`은 답 숫자 칸이 붙인다. */
  readonly totalNumber: string;
  readonly groups: readonly FirmResultGroupView[];
  /** 다음 100곳으로 가는 주소다. 마지막 쪽이면 null이다. */
  readonly nextHref: FirmSearchRoute | null;
  /** 오늘 찾은 횟수 한 줄이다. */
  readonly quotaText: string;
  readonly empty: boolean;
}

const KST = 'Asia/Seoul';

/** 마지막 투찰일이다. 올해면 `12-11`, 다른 해면 `2025-03-08`이다(ui-words 날짜 꼴). 기준 날은 응답 시각이다 — 화면이 시계를 읽지 않는다. */
export function lastBidText(at: string | null, today: Temporal.PlainDate): string {
  if (at === null) return '–';
  return dayText(Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate(), today);
}

function rowView(row: Ready['rows'][number], today: Temporal.PlainDate): FirmResultRowView {
  return {
    key: row.supplierPartyId,
    href: buildFirmRoute({ supplierPartyId: row.supplierPartyId }),
    name: row.name,
    school: row.recent.topOrganization?.name ?? null,
    auctionText: formatCount(row.recent.auctionCount),
    wonText: formatCount(row.recent.wonCount),
    lastBidText: lastBidText(row.lastBidAt, today)
  };
}

/**
 * 한 쪽을 그릴 꼴이다. 이름 같은 업체는 서버가 맨 앞에 모으므로 그 줄들만 첫 묶음으로 떼고 머리에 전체 수(`sameNameCount`)를 단다 — 쪽을 넘겨도
 * 같은 수다. 다음 쪽 주소는 검색어와 커서만 싣는다(다음 쪽은 하루 검색 횟수를 쓰지 않는다).
 */
export function presentFirmResults(q: string, response: Ready): FirmResultsView {
  const today = Temporal.Instant.from(response.meta.asOf).toZonedDateTimeISO(KST).toPlainDate();
  const rows = response.rows.map((row) => ({ same: row.sameName, view: rowView(row, today) }));
  const same = rows.filter((row) => row.same).map((row) => row.view);
  const others = rows.filter((row) => !row.same).map((row) => row.view);
  const groups: FirmResultGroupView[] = [];
  if (same.length > 0)
    groups.push({
      key: 'same-name',
      title: `이름 같은 업체 ${formatCount(response.sameNameCount, '곳')}`,
      rows: same
    });
  if (others.length > 0)
    groups.push({ key: 'others', title: same.length > 0 ? '이름에 든 업체' : null, rows: others });
  const next =
    response.nextCursor === null ? null : buildFirmSearchRoute({ q, cursor: response.nextCursor });
  return {
    totalNumber: groupDigits(response.totalCount),
    groups,
    nextHref: next,
    quotaText: `오늘 ${formatCount(response.quota.used, '번')} 찾았어요. 하루 ${formatCount(response.quota.limit, '번')}까지 찾을 수 있어요.`,
    empty: response.rows.length === 0
  };
}
