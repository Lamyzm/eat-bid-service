/**
 * @module 책임: 업체 상세 route에서 주소의 숫자 업체 ID·보는 범위를 읽어 세 조회(머리·요약, 넣은 공고, 이 계정 사업장)를 주입받아 실행하고, 없는
 * 업체·이용권 없음·첫 계산 전·업체 판을 화면 상태 하나로 모은다(#1005).
 *
 * 넣은 공고는 머리·요약 응답이 고른 범위(`scope`)를 그대로 보내 한 번에 1000줄까지 읽는다 — 점 그림과 표가 같은 줄을 쓰고, 표의 `전체/낙찰만`
 * 거르기는 화면이 이 줄 안에서 한다. 사업장 목록을 못 읽으면 `내 사업장` 표지만 빠진다 — 늦게 붙는 표지가 잘못 붙는 표지보다 낫다.
 */
import {
  firmProfileQuerySchema,
  MAX_FIRM_BIDS_LIMIT,
  type FirmBidsQuery,
  type FirmProfileQuery
} from '@eatbid/contracts/api/v1/firms';

import { Temporal } from '@eatbid/domain';

import type { MyBusinessesRead } from '@/api/account/server';
import type { FirmBidsRead, FirmProfileRead } from '@/api/firms/server';

import { presentFirmBids } from './_bids/utils/present-firm-bids';
import type { FirmBoard } from './_utils/firm-view';
import {
  presentHeading,
  presentItems,
  presentMonths,
  presentScope,
  presentSummary,
  type MyFirms
} from './_utils/present-firm';
import { presentSchools, presentWinners } from './_rail/utils/present-rail';
import { presentFirmValues } from './_values/utils/present-firm-values';

export type FirmView =
  | FirmBoard
  | { readonly kind: 'not-found' }
  | { readonly kind: 'no-pass' }
  | { readonly kind: 'not-yet'; readonly name: string };

type SearchValue = string | string[] | undefined;

export interface Dependencies {
  readonly supplierPartyId: string;
  readonly search: Readonly<Record<string, SearchValue>>;
  readonly readProfile: (input: {
    readonly supplierPartyId: string;
    readonly query: FirmProfileQuery;
  }) => Promise<FirmProfileRead>;
  readonly readBids: (input: {
    readonly supplierPartyId: string;
    readonly query: Partial<FirmBidsQuery>;
  }) => Promise<FirmBidsRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
}

/**
 * 오른쪽 열의 학교 마지막 날·가져간 업체 낙찰 값을 서버가 같은 범위 전체에서 세어 싣게 하고(#1118), 숫자가 어느 수집까지 담았는지를 함께 받아 요약의 기준
 * 시각으로 쓴다(#1359).
 */
const INCLUDE: NonNullable<FirmProfileQuery['include']> = ['top-details', 'collected'];

/** 주소의 업체 id는 선행 0 없는 양의 10진 정수다(ADR 0018). 그 밖은 없는 업체다. */
const SUPPLIER_PARTY_ID = /^[1-9]\d{0,18}$/;

function single(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 손으로 고친 주소의 범위가 계약을 어기면 기본 범위로 연다 — 400 화면으로 보내지 않는다. */
export function scopeQuery(search: Readonly<Record<string, SearchValue>>): FirmProfileQuery {
  const raw = Object.fromEntries(
    (['period', 'awardMethod', 'floorRate', 'bundle'] as const).flatMap((key) => {
      const value = single(search[key]);
      return value === undefined ? [] : [[key, value]];
    })
  );
  const parsed = firmProfileQuerySchema.safeParse(raw);
  return parsed.success ? parsed.data : { bundle: 'most-entered' };
}

async function myFirms(read: () => Promise<MyBusinessesRead>): Promise<MyFirms> {
  try {
    const listed = await read();
    if (listed.kind !== 'businesses') return new Map();
    return new Map(
      listed.response.businesses.flatMap((business, index) =>
        business.supplier.kind === 'linked'
          ? [
              [
                business.supplier.supplierPartyId,
                business.supplierLabel ?? `사업장 ${index + 1}`
              ] as const
            ]
          : []
      )
    );
  } catch {
    return new Map();
  }
}

export async function loadFirm(dependencies: Dependencies): Promise<FirmView> {
  const { supplierPartyId } = dependencies;
  if (!SUPPLIER_PARTY_ID.test(supplierPartyId)) return { kind: 'not-found' };
  const [asked, mine] = await Promise.all([
    dependencies.readProfile({
      supplierPartyId,
      query: { ...scopeQuery(dependencies.search), include: INCLUDE }
    }),
    myFirms(dependencies.readBusinesses)
  ]);
  // 서버가 주소의 범위를 거절하면 기본 범위로 다시 연다 — 손으로 고친 주소가 오류 화면이 되지 않게 한다.
  const profile =
    asked.kind === 'invalid-scope'
      ? await dependencies.readProfile({
          supplierPartyId,
          query: { bundle: 'most-entered', include: INCLUDE }
        })
      : asked;
  if (profile.kind === 'invalid-scope') throw new Error('기본 범위 업체 상세를 서버가 거절했다');
  if (profile.kind === 'not-found') return { kind: 'not-found' };
  if (profile.response.state === 'no-pass') return { kind: 'no-pass' };
  const ready = profile.response;
  // 업체 회차 mart 첫 계산 전에는 머리 이름만 있다(06 §6.3).
  if (ready.meta.lineage.buildId === null)
    return { kind: 'not-yet', name: ready.firm.name ?? '이름 모름' };
  const bids = await dependencies.readBids({
    supplierPartyId,
    query: {
      period: ready.scope.period,
      ...(ready.scope.awardMethod === null
        ? {}
        : { awardMethod: ready.scope.awardMethod.codeValueId }),
      ...(ready.scope.floorRate === null ? {} : { floorRate: ready.scope.floorRate.value }),
      limit: MAX_FIRM_BIDS_LIMIT
    }
  });
  if (bids.kind === 'not-found') return { kind: 'not-found' };
  if (bids.response.state === 'no-pass') return { kind: 'no-pass' };
  const rows = bids.response.rows;
  return {
    kind: 'ready',
    heading: presentHeading(ready, mine),
    scope: presentScope(ready),
    summary: presentSummary(ready, rows),
    months: presentMonths(ready),
    values: presentFirmValues(rows, ready.meta.asOf),
    bids: presentFirmBids({
      rows,
      totalCount: bids.response.totalCount,
      asOf: ready.meta.asOf,
      mine
    }),
    items: presentItems(ready),
    schools: presentSchools(ready),
    winners: presentWinners(ready, mine),
    sourceText: '출처 eaT 개찰 결과',
    today: Temporal.Instant.from(ready.meta.asOf)
      .toZonedDateTimeISO('Asia/Seoul')
      .toPlainDate()
      .toString()
  };
}
