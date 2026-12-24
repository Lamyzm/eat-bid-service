/**
 * @module 책임: 새 홈의 전국 현황판과 1위 업체 칸(#1182)이 읽는 네 조회 — 공고지역별 건수, 새 공고와 결과가 섞인 목록, 오늘의 업체 순위, 수집 표지 — 를 재현하는
 * 브라우저 검증 전용 응답기다. 새 홈 계정(`fixture-home-`)에만 답해 다른 화면의 시험을 바꾸지 않는다.
 */
import {
  intakeFeedV1Operations,
  intakeRegionsV1Operations,
  intakeTodayV1Operations,
  intakeV1Operations,
  maxIntakeTodayWinners,
  type IntakeTodayResultRow
} from '@eatbid/contracts/api/v1/intake';

import { HOME_NOW, HOME_TODAY } from './home/source';
import { feedOf } from './national/feed';
import { regionCounts, type NationalRows } from './national/regions';
import {
  COLLECTED_THROUGH,
  USUAL_THROUGH,
  nationalAccountOf,
  type NationalAccount,
  type NationalScene
} from './national/scene';
import {
  ARRIVING_RESULTS,
  NOTICE_SOURCE,
  OPENING_SOURCE,
  RESULT_SOURCE,
  YESTERDAY_NOTICES,
  YESTERDAY_RESULTS,
  arrivedBy,
  withUnreadRegions
} from './national/source';

const SLOW_MILLISECONDS = 1_800;
const NOTICE_BUILD = 7_001;
/** 새 홈의 내 칸이 센 build와 같다(`home/responses.ts`). 다르면 홈이 열리자마자 내 칸을 다시 읽는다. */
const RESULT_BUILD = 40;
/** `unplaced`에서 지역을 읽지 못한 오늘 개찰 공고 수다. */
export const UNPLACED_OPENINGS = 37;

/** 계정마다 뒤늦게 결과가 들어온 횟수다. 횟수만큼 담은 결과 수집의 시각이 나아가고 build는 그대로다(ADR 0139). */
const arrivals = new Map<string, number>();

export function resetNationalArrivals(): void {
  arrivals.clear();
}

/** 새 결과 셋이 들어온다. 시험이 부를 때만 들어온다 — 표지를 읽을 때마다 들어오게 하면 화면이 표지를 몇 번 읽었는지에 따라 소식의 수가 달라진다(#1343). */
export function nationalArrivalResponse(request: Request): Response {
  const account = nationalAccountOf(request);
  if (account === undefined) return new Response(null, { status: 404 });
  arrivals.set(account.key, (arrivals.get(account.key) ?? 0) + 1);
  return new Response(null, { status: 204 });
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

/** 같은 이름이 여러 번 온 칸은 배열로 편다. */
function queryOf(searchParams: URLSearchParams) {
  return Object.fromEntries(
    [...new Set(searchParams.keys())].map((name) => {
      const values = searchParams.getAll(name);
      return [name, values.length === 1 ? values[0] : values];
    })
  );
}

export async function nationalHomeResponse(request: Request): Promise<Response | undefined> {
  const account = nationalAccountOf(request);
  if (account === undefined) return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const { getIntakeStatus } = intakeV1Operations;
  const { getIntakeRegionCounts } = intakeRegionsV1Operations;
  const { listIntakeFeed } = intakeFeedV1Operations;
  const { listTodayIntake } = intakeTodayV1Operations;
  const operation = [getIntakeStatus, getIntakeRegionCounts, listIntakeFeed, listTodayIntake].find(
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
  if (operation === getIntakeRegionCounts) {
    const asked = getIntakeRegionCounts.querySchema.safeParse(queryOf(searchParams));
    if (!asked.success) return Response.json({ title: 'bad query' }, { status: 400 });
    return Response.json(
      getIntakeRegionCounts.successResponses[200].schema.parse(
        regionsOf(account, asked.data.include !== undefined)
      )
    );
  }
  if (operation === listIntakeFeed) {
    const asked = listIntakeFeed.querySchema.safeParse(queryOf(searchParams));
    if (!asked.success) return Response.json({ title: 'bad query' }, { status: 400 });
    return Response.json(
      listIntakeFeed.successResponses[200].schema.parse({
        ...feedOf(listedRows(account), asked.data),
        listedDay: IS_EMPTY_TODAY.has(account.scene) ? HOME_YESTERDAY : HOME_TODAY,
        meta: metaOf(account, 'intake-feed-v1', asked.data.include !== undefined)
      })
    );
  }
  const query = listTodayIntake.querySchema.safeParse(queryOf(searchParams));
  if (!query.success) return Response.json({ title: 'bad query' }, { status: 400 });
  return Response.json(listTodayIntake.successResponses[200].schema.parse(winnersToday(account)));
}

function statusOf(account: NationalAccount, visibleThrough: boolean) {
  const late = COLLECTED_THROUGH[account.scene];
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
      roundSummaryBuildId: String(RESULT_BUILD),
      ...(visibleThrough
        ? { noticesThrough: through, resultsThrough: resultsThroughOf(account) }
        : {})
    },
    asOf: readAt(account)
  };
}

/** 서버가 답한 시각이다. 새 결과가 들어올 때마다 1초씩 나아간다. 화면은 표지의 시각이 바뀔 때마다 뒤처진 조회를 한 번 다시 읽는다. */
function readAt({ key }: NationalAccount): string {
  const at = new Date(Date.parse(HOME_NOW) + (arrivals.get(key) ?? 0) * 1_000);
  return at.toISOString().replace('.000Z', 'Z');
}

/** 응답이 담은 마지막 결과 수집의 시각이다. 새 결과가 들어올 때마다 1초씩 나아간다. */
function resultsThroughOf({ key, scene }: NationalAccount): string {
  const from = Date.parse(COLLECTED_THROUGH[scene] ?? USUAL_THROUGH);
  const through = new Date(from + (arrivals.get(key) ?? 0) * 1_000);
  return through.toISOString().replace('.000Z', 'Z');
}

const lineageOf = (buildId: string) => ({
  buildId,
  sourceReleaseId: null,
  calcVersion: 'fixture-v1',
  computedAt: USUAL_THROUGH,
  coverage: 'unknown',
  regionScheme: 'eat.notice-region'
});

/** 상황마다 화면이 읽을 수 있는 줄이다. `arrived`는 뒤늦게 들어온 결과 수다. */
export function nationalRows(scene: NationalScene, arrived = 0): NationalRows {
  if (scene === 'holiday' || scene === 'blank') return { notices: [], results: [], openings: [] };
  const through = COLLECTED_THROUGH[scene] ?? HOME_NOW;
  const notices = arrivedBy(NOTICE_SOURCE, through);
  const fresh = ARRIVING_RESULTS.slice(0, arrived).toReversed();
  const results = [...fresh, ...arrivedBy(RESULT_SOURCE, through)];
  if (scene !== 'unplaced') return { notices, results, openings: OPENING_SOURCE };
  const unread = Array.from({ length: UNPLACED_OPENINGS }, () => ({ sido: null, sigungu: null }));
  return {
    notices: withUnreadRegions(notices),
    results: withUnreadRegions(results),
    openings: [...OPENING_SOURCE, ...unread]
  };
}

const HOME_YESTERDAY = '2026-12-22';
/** 오늘 전국에 들어온 소식이 하나도 없어 목록이 어제 것을 잇는 상황이다. `blank`는 거슬러 갈 것도 없어 오늘의 빈 목록이다. */
const IS_EMPTY_TODAY: ReadonlySet<NationalScene> = new Set(['holiday', 'stalled']);

/** 목록이 읽는 줄이다. 건수(`nationalRows`)는 늘 오늘 것이다. */
function listedRows(account: NationalAccount): NationalRows {
  return IS_EMPTY_TODAY.has(account.scene)
    ? { notices: YESTERDAY_NOTICES, results: YESTERDAY_RESULTS, openings: [] }
    : nationalRows(account.scene, arrivedCount(account));
}

const arrivedCount = ({ key }: NationalAccount) => (arrivals.get(key) ?? 0) * 3;

function metaOf(account: NationalAccount, calculationVersion: string, withCollected: boolean) {
  return {
    asOf: readAt(account),
    day: HOME_TODAY,
    lineage: {
      notices: lineageOf(String(NOTICE_BUILD)),
      results: lineageOf(String(RESULT_BUILD))
    },
    ...(withCollected
      ? {
          collected: {
            resultsThrough: resultsThroughOf(account),
            publicationsAfterBuild: arrivals.get(account.key) ?? 0
          }
        }
      : {}),
    calculationVersion
  };
}

function regionsOf(account: NationalAccount, withCollected: boolean) {
  return {
    ...regionCounts(nationalRows(account.scene, arrivedCount(account)), HOME_TODAY),
    nextOpening:
      account.scene === 'holiday' ? { day: '2026-12-24', openings: OPENING_SOURCE.length } : null,
    meta: metaOf(account, 'intake-regions-v1', withCollected)
  };
}

/** 1위 업체 칸이 읽는 오늘 결과다. 줄은 싣지 않는다. */
function winnersToday(account: NationalAccount) {
  const { results } = nationalRows(account.scene, arrivedCount(account));
  return {
    kind: 'results',
    runs: [],
    rows: [],
    nextCursor: null,
    bySido: { sidos: [], unknownRegionCount: 0 },
    meta: {
      asOf: readAt(account),
      day: HOME_TODAY,
      lineage: lineageOf(String(RESULT_BUILD)),
      calculationVersion: 'intake-today-v1',
      sampleCount: results.length
    },
    winners: winnersOf(results)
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
