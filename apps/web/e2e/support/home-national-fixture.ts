/**
 * @module 책임: 새 홈의 전국 칸(#1182)이 읽는 세 조회 — 전국 개찰 수, 오늘 수집의 최근 줄·품목 수·업체 순위, 수집 표지 — 를 재현하는 브라우저 검증 전용
 * 응답기다. 새 홈 계정(`fixture-home-`)에만 답해 다른 화면의 시험을 바꾸지 않는다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import {
  intakeOpeningsV1Operations,
  intakeTodayRecentRows,
  intakeTodayV1Operations,
  intakeV1Operations,
  maxIntakeTodayWinners,
  type IntakeTodayNoticeRow,
  type IntakeTodayQuery,
  type IntakeTodayResultRow
} from '@eatbid/contracts/api/v1/intake';

import { NATIONAL_SIDOS } from '../../src/app/(workspace)/home/__fixtures__/national';
import { HOME_NOW, HOME_TODAY } from './home/source';
import { nationalAccountOf, type NationalAccount, type NationalScene } from './national/scene';
import { ARRIVING_RESULTS, NOTICE_SOURCE, RESULT_SOURCE, arrivedBy } from './national/source';

const SLOW_MILLISECONDS = 1_800;
const NOTICE_BUILD = 7_001;
/** 새 홈의 내 칸이 센 build와 같다(`home/responses.ts`). 다르면 홈이 열리자마자 내 칸을 다시 읽는다. */
const RESULT_BUILD = 40;
/** 상황마다 화면이 반영한 마지막 수집 시각이다. */
const THROUGH: Partial<Record<NationalScene, string>> = {
  late: '2026-12-23T01:30:00Z',
  stalled: '2026-12-22T09:30:00Z'
};
const USUAL_THROUGH = '2026-12-23T02:21:00Z';
/** `unplaced`에서 지역을 읽지 못한 공고 수다. */
export const UNPLACED_OPENINGS = 37;

const arrivals = new Map<string, number>();

export function resetNationalArrivals(): void {
  arrivals.clear();
}

const unavailable = () =>
  Response.json(
    {
      type: 'https://eatbid.dev/problems/dependency-unavailable',
      title: '의존성을 사용할 수 없음',
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
      requestId: 'fixture-national-503'
    },
    { status: 503 }
  );

export async function nationalHomeResponse(request: Request): Promise<Response | undefined> {
  const account = nationalAccountOf(request);
  if (account === undefined) return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const { getIntakeStatus } = intakeV1Operations;
  const { getIntakeOpenings } = intakeOpeningsV1Operations;
  const { listTodayIntake } = intakeTodayV1Operations;
  const operation = [getIntakeStatus, getIntakeOpenings, listTodayIntake].find(
    (entry) => entry.openApiPath === pathname
  );
  if (operation === undefined) return undefined;
  if (account.slow) await Bun.sleep(SLOW_MILLISECONDS);
  if (account.scene === 'cut') return unavailable();

  if (operation === getIntakeStatus)
    return Response.json(
      getIntakeStatus.successResponses[200].schema.parse(
        statusOf(account, searchParams.has('include'))
      )
    );
  if (operation === getIntakeOpenings)
    return Response.json(
      getIntakeOpenings.successResponses[200].schema.parse(openingsOf(account.scene))
    );
  const names = [...new Set(searchParams.keys())];
  const query = listTodayIntake.querySchema.safeParse(
    Object.fromEntries(
      names.map((name) => {
        const values = searchParams.getAll(name);
        return [name, values.length === 1 ? values[0] : values];
      })
    )
  );
  if (!query.success) return Response.json({ title: 'bad query' }, { status: 400 });
  return Response.json(
    listTodayIntake.successResponses[200].schema.parse(todayOf(account, query.data))
  );
}

/** 표지를 읽을 때마다 `live`에만 새 결과 셋이 붙는다. 붙은 만큼 결과 갈래의 build가 바뀐다. */
function statusOf(account: NationalAccount, visibleThrough: boolean) {
  const late = THROUGH[account.scene];
  if (account.scene === 'live') arrivals.set(account.key, (arrivals.get(account.key) ?? 0) + 1);
  const through = late ?? USUAL_THROUGH;
  const lane = {
    state: late === undefined ? 'fresh' : 'late',
    lastPublishedAt: through,
    runningSince: null
  };
  return {
    notices: lane,
    results: lane,
    visible: {
      openAuctionBuildId: String(NOTICE_BUILD),
      roundSummaryBuildId: resultBuildOf(account),
      ...(visibleThrough ? { noticesThrough: through, resultsThrough: through } : {})
    },
    asOf: HOME_NOW
  };
}

function resultBuildOf({ key }: NationalAccount): string {
  return String(RESULT_BUILD + (arrivals.get(key) ?? 0));
}

const lineageOf = (buildId: string) => ({
  buildId,
  sourceReleaseId: null,
  calcVersion: 'fixture-v1',
  computedAt: USUAL_THROUGH,
  coverage: 'unknown',
  regionScheme: 'eat.notice-region'
});

function openingsOf(scene: NationalScene) {
  const meta = {
    asOf: HOME_NOW,
    lineage: lineageOf(String(RESULT_BUILD)),
    calculationVersion: 'intake-openings-v1'
  };
  if (scene === 'blank') return { kind: 'none', meta };
  const unknownRegionCount = scene === 'unplaced' ? UNPLACED_OPENINGS : 0;
  return {
    kind: 'rows',
    day: scene === 'holiday' ? '2026-12-24' : HOME_TODAY,
    today: scene !== 'holiday',
    total: NATIONAL_SIDOS.reduce((sum, { count }) => sum + count, unknownRegionCount),
    bySido: { sidos: NATIONAL_SIDOS, unknownRegionCount },
    meta
  };
}

type Row = IntakeTodayNoticeRow | IntakeTodayResultRow;

function bySidoOf(rows: readonly Row[]) {
  const counts = countOf(rows.map((row) => row.region.sido?.codeValueId));
  return {
    sidos: NATIONAL_SIDOS.flatMap((sido) => {
      const count = counts.get(sido.sido.codeValueId) ?? 0;
      return count === 0 ? [] : [{ ...sido, count }];
    }).toSorted((left, right) => right.count - left.count),
    unknownRegionCount: 0
  };
}

function todayOf(
  account: NationalAccount,
  { kind, sido, include = [], ...filter }: IntakeTodayQuery
) {
  const resting = account.scene === 'holiday' || account.scene === 'blank';
  const through = THROUGH[account.scene] ?? HOME_NOW;
  const inSido = (row: Row) => sido === undefined || row.region.sido?.codeValueId === sido;
  const common = (rows: readonly Row[], buildId: string) => ({
    kind,
    runs: [],
    rows: [],
    nextCursor: null,
    bySido: bySidoOf(rows),
    meta: {
      asOf: HOME_NOW,
      day: HOME_TODAY,
      lineage: lineageOf(buildId),
      calculationVersion: 'intake-today-v1',
      sampleCount: rows.length
    }
  });

  if (kind === 'notices') {
    const rows = resting ? [] : arrivedBy(NOTICE_SOURCE, through);
    const found = rows.filter((row) => inSido(row) && matches(row, filter));
    return {
      ...common(rows, String(NOTICE_BUILD)),
      ...(include.includes('recent')
        ? {
            recent: {
              total: found.length,
              rows: found.slice(0, intakeTodayRecentRows),
              lastNoticeDay: resting ? '2026-12-18' : '2026-12-22'
            }
          }
        : {}),
      ...(include.includes('item-counts') ? { itemCounts: itemCountsOf(rows) } : {})
    };
  }

  const fresh = ARRIVING_RESULTS.slice(0, (arrivals.get(account.key) ?? 0) * 3).toReversed();
  const rows = resting ? [] : [...fresh, ...arrivedBy(RESULT_SOURCE, through)];
  const found = rows.filter(inSido);
  return {
    ...common(rows, resultBuildOf(account)),
    ...(include.includes('recent')
      ? { recent: { total: found.length, rows: found.slice(0, intakeTodayRecentRows) } }
      : {}),
    ...(include.includes('winners') ? { winners: winnersOf(rows) } : {})
  };
}

const atomsOf = ({ itemLabel }: IntakeTodayNoticeRow) => {
  const names = itemLabel?.split(',').map((name) => name.trim()) ?? [];
  return AUCTION_ITEM_ATOMS.filter((item) => names.includes(item));
};

function matches(
  row: IntakeTodayNoticeRow,
  { items, itemUnknown, q }: Pick<IntakeTodayQuery, 'items' | 'itemUnknown' | 'q'>
): boolean {
  const atoms = atomsOf(row);
  if (itemUnknown === 'only' && atoms.length > 0) return false;
  if (items !== undefined && !items.some((item) => atoms.includes(item))) return false;
  return (
    q === undefined ||
    [row.organization?.label, row.title, row.displayBidNo].some((text) => text?.includes(q))
  );
}

function itemCountsOf(rows: readonly IntakeTodayNoticeRow[]) {
  const atoms = rows.map(atomsOf);
  return {
    items: AUCTION_ITEM_ATOMS.map((item) => ({
      item,
      count: atoms.filter((names) => names.includes(item)).length
    })),
    unknownItemCount: atoms.filter((names) => names.length === 0).length
  };
}

function winnersOf(rows: readonly IntakeTodayResultRow[]) {
  const wins = rows.flatMap(({ winner }) => (winner === null ? [] : [winner]));
  const counts = countOf(wins.map(({ supplierPartyId }) => supplierPartyId));
  const labels = new Map(wins.map(({ supplierPartyId, label }) => [supplierPartyId, label]));
  const firms = [...counts]
    .map(([supplierPartyId, auctionCount]) => ({
      supplierPartyId,
      auctionCount,
      name: labels.get(supplierPartyId) ?? null
    }))
    .toSorted(
      (left, right) =>
        right.auctionCount - left.auctionCount ||
        (left.name ?? '').localeCompare(right.name ?? '', 'ko')
    );
  return {
    results: rows.length,
    awarded: wins.length,
    top: firms.slice(0, maxIntakeTodayWinners).map((firm) => ({
      ...firm,
      rank: 1 + firms.filter(({ auctionCount }) => auctionCount > firm.auctionCount).length
    }))
  };
}

function countOf<Key>(keys: readonly Key[]): ReadonlyMap<Key, number> {
  const counts = new Map<Key, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}
