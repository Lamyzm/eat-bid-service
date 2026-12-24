/**
 * @module 책임: 업체 찾기·업체 상세(`searchFirms`·`getFirmProfile`·`listFirmBids`, #1005)를 재현하는 브라우저 검증 전용 fixture 응답기다. 제품
 * 코드는 import하지 않는다. 업체 이름·학교는 합성이다. `가람`은 이름 같은 업체 하나를 포함해 열두 곳, `영푸드`는 이름이 똑같은 업체가 시도마다
 * 열한 곳(주로 낸 지역으로만 갈리는 표본, #1110)이고, 업체 3234는 12달 249건의 넣은 공고를 낸다. `include=main-area`면 줄마다 주로 낸 지역을,
 * `include=collected`면 숫자가 담은 결과 수집의 범위(#1359)를 싣는다.
 */
import {
  firmBidsV1ResponseSchema,
  firmProfileV1ResponseSchema,
  firmSearchV1ResponseSchema,
  firmV1Operations
} from '@eatbid/contracts/api/v1/firms';

export const FIXTURE_FIRM_ID = '3234';
export const FIXTURE_FIRM_NAME = '가람축산';
/** 기본 계정의 연결 사업장(`my-businesses-fixture`의 4101)이다. 가져간 업체에 섞어 `내 사업장` 표지를 본다. */
const MY_FIRM_ID = '4101';

const AS_OF = '2026-12-16T09:00:00Z';
const rate = (value: string) => ({ value, unit: 'percentage-points' as const });
const method = { codeValueId: '31', code: '01', scheme: 'eat:award-method', label: '최저가' };
const lineage = {
  buildId: '5285',
  sourceReleaseId: null,
  calcVersion: 'firm-round-v1',
  computedAt: '2026-12-11T11:40:00Z',
  coverage: 'complete' as const,
  regionScheme: null
};
/** 밤 build보다 늦게 끝난 결과 수집이다. 화면의 기준 시각은 둘 중 늦은 이 시각이어야 한다. */
const collected = { resultsThrough: '2026-12-16T08:12:00Z', publicationsAfterBuild: 3 };
const SCHOOLS = [
  '가람초등학교',
  '나래중학교',
  '다솜고등학교',
  '마루초등학교',
  '바다중학교',
  '새봄초등학교'
];
const WINNERS = ['나래유통', '다솜푸드', '마루식품', '바다상회'];

const pathPattern = (path: string) => new RegExp(`^${path.replace(/\{[A-Za-z]+\}/, '([^/]+)')}$`);
const PROFILE_PATTERN = pathPattern(firmV1Operations.getFirmProfile.openApiPath);
const BIDS_PATTERN = pathPattern(firmV1Operations.listFirmBids.openApiPath);

function problem(status: 404 | 429): Response {
  const body = {
    type:
      status === 404
        ? 'https://eatbid.dev/problems/not-found'
        : 'https://eatbid.dev/problems/rate-limited',
    title: status === 404 ? '업체를 찾을 수 없음' : '오늘 검색 횟수를 다 씀',
    status,
    code: status === 404 ? 'NOT_FOUND' : 'RATE_LIMITED',
    requestId: `fixture-firm-${status}`
  };
  return Response.json(body, { status, headers: { 'content-type': 'application/problem+json' } });
}

function four(value: number): string {
  return value.toFixed(4);
}

/** 번호로 정해 매번 같은 난수다(선형 합동). 실제 투찰처럼 흩어 보이되 시험이 같은 줄을 본다. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

/** 방학 달(1·2·8월)은 공고가 적다 — 달마다 공고 수가 학기에 몰리는 실제 꼴이다. */
const MONTH_WEIGHT = [0.4, 0.5, 1.2, 1.1, 1.1, 1.0, 1.0, 0.5, 1.2, 1.1, 1.1, 1.0] as const;

/**
 * 12달 249건이다. 하한선은 공고마다 87.3~88.6%에 흩어지고, 이 업체 값은 대부분 하한선 바로 위(0~0.15%p)에 몰리며 가끔 멀리(0.6%p까지) 넣고,
 * 넷에 하나꼴로 하한선 바로 아래(하한미달)다. 셋은 낙찰이다.
 */
const BIDS = (() => {
  const random = seeded(3234);
  const days: number[] = [];
  while (days.length < 249) {
    const day = Math.floor(random() * 340);
    const month = new Date(Date.UTC(2025, 11, 10) + day * 86_400_000).getUTCMonth();
    if (random() < (MONTH_WEIGHT[month] ?? 1) / 1.2) days.push(day);
  }
  days.sort((left, right) => right - left);
  const awardedAt = new Set([12, 97, 181]);
  return days.map((day, index) => {
    const opened = new Date(Date.UTC(2025, 11, 10, 1) + day * 86_400_000);
    const floor = 87.3 + random() * 1.3;
    const roll = random();
    const awarded = awardedAt.has(index);
    // 하한미달은 하한선 바로 아래에 몰리고(대부분 0.1%p 안), 하한 위는 0.15%p 안이 대부분이다.
    const gap = awarded
      ? 0.005 + random() * 0.03
      : roll < 0.26
        ? -(random() ** 2) * 0.35 - 0.001
        : roll < 0.9
          ? random() ** 1.6 * 0.15
          : 0.15 + random() * 0.45;
    const value = floor + gap;
    const below = !awarded && gap < 0;
    const winnerIndex = index % 5;
    const winner = awarded
      ? { supplierPartyId: FIXTURE_FIRM_ID, name: FIXTURE_FIRM_NAME }
      : winnerIndex === 4
        ? { supplierPartyId: MY_FIRM_ID, name: '해들식품' }
        : { supplierPartyId: String(9001 + winnerIndex), name: WINNERS[winnerIndex] ?? '나래유통' };
    return {
      auctionId: String(800_000 + index),
      openedAt: opened.toISOString().replace('.000Z', 'Z'),
      organization: {
        organizationId: String(41 + (index % SCHOOLS.length)),
        name: SCHOOLS[index % SCHOOLS.length] ?? '가람초등학교',
        type: 'school'
      },
      awardMethod: method,
      floorRate: rate('88.000'),
      item: null,
      rosterSize: 70,
      submissionCount: 55 + Math.floor(random() * 15),
      bidRate: rate(four(value)),
      dayFloorBidRate: rate(four(floor)),
      awardedBidRate: rate(four(awarded ? value : floor + random() * 0.05)),
      result: awarded
        ? ('awarded' as const)
        : below
          ? ('below-floor' as const)
          : ('above-floor' as const),
      winner
    };
  });
})();

/** 서버처럼 같은 범위 전체에서 학교 마지막 개찰과 가져간 업체 낙찰 값(아래쪽 가운데·늦은 셋)을 센다(#1118). */
function schoolLastOpenedAt(organizationId: string): string | undefined {
  return BIDS.find((row) => row.organization.organizationId === organizationId)?.openedAt;
}

function winnerAwardedBidRate(supplierPartyId: string) {
  const values = BIDS.filter((row) => row.winner.supplierPartyId === supplierPartyId).map(
    (row) => row.awardedBidRate.value
  );
  const sorted = values.toSorted((left, right) => Number(left) - Number(right));
  const middle = sorted[Math.floor((sorted.length - 1) / 2)];
  return {
    median: middle === undefined ? null : rate(middle),
    sampleCount: values.length,
    latest: values.slice(0, 3).map(rate)
  };
}

function profileBody(includeTopDetails: boolean, includeCollected = false) {
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${index === 0 ? 2025 : 2026}-${String(index === 0 ? 12 : index).padStart(2, '0')}`;
    const rows = BIDS.filter((row) => row.openedAt.startsWith(month));
    return {
      month,
      auctionCount: rows.length,
      wonCount: rows.filter((row) => row.result === 'awarded').length
    };
  });
  const count = (result: string) => BIDS.filter((row) => row.result === result).length;
  return {
    state: 'ready',
    firm: {
      supplierPartyId: FIXTURE_FIRM_ID,
      name: FIXTURE_FIRM_NAME,
      previousNames: [{ name: '가람식품', lastSeenAt: '2025-03-01T00:00:00Z' }],
      mainArea: {
        codeValueId: '7651',
        code: '15653',
        scheme: 'eat:eligibility-area',
        label: '경남/양산시'
      },
      lastBidAt: BIDS[0]?.openedAt ?? null
    },
    scope: { period: '12m', awardMethod: method, floorRate: rate('88.000'), widened: false },
    bundles: [
      { awardMethod: method, floorRate: rate('88.000'), auctionCount: 249 },
      { awardMethod: method, floorRate: rate('90.000'), auctionCount: 63 },
      {
        awardMethod: {
          codeValueId: '32',
          code: '02',
          scheme: 'eat:award-method',
          label: '적격심사'
        },
        floorRate: rate('84.245'),
        auctionCount: 26
      }
    ],
    summary: {
      auctionCount: BIDS.length,
      results: {
        awarded: count('awarded'),
        aboveFloor: count('above-floor'),
        belowFloor: count('below-floor'),
        notAwarded: 0,
        unknown: 0
      },
      wonBidRate: { median: rate('88.0310'), sampleCount: count('awarded') },
      participants: { median: 64, sampleCount: BIDS.length }
    },
    months,
    items: {
      observedFromMonth: '2026-09',
      sampleCount: 131,
      rows: [
        {
          item: { codeValueId: '91', code: 'A', scheme: 'eat:item', label: '농산물' },
          auctionCount: 81
        },
        {
          item: { codeValueId: '92', code: 'B', scheme: 'eat:item', label: '가공식품' },
          auctionCount: 73
        },
        {
          item: { codeValueId: '93', code: 'C', scheme: 'eat:item', label: '수산물' },
          auctionCount: 17
        },
        { item: null, auctionCount: 49 }
      ]
    },
    topOrganizations: SCHOOLS.slice(0, 5).map((name, index) => ({
      organization: { organizationId: String(41 + index), name, type: 'school' },
      auctionCount: 42 - index,
      wonCount: index === 0 ? 1 : 0,
      ...(includeTopDetails ? { lastOpenedAt: schoolLastOpenedAt(String(41 + index)) } : {})
    })),
    topWinners: [
      { supplierPartyId: '9001', name: '나래유통', auctionCount: 50 },
      { supplierPartyId: MY_FIRM_ID, name: '해들식품', auctionCount: 49 },
      { supplierPartyId: '9002', name: '다솜푸드', auctionCount: 48 },
      { supplierPartyId: '9003', name: '마루식품', auctionCount: 47 },
      { supplierPartyId: '9004', name: '바다상회', auctionCount: 47 }
    ].map((winner) =>
      includeTopDetails
        ? { ...winner, awardedBidRate: winnerAwardedBidRate(winner.supplierPartyId) }
        : winner
    ),
    meta: {
      asOf: AS_OF,
      window: { fromMonth: '2025-12', throughMonth: '2026-11' },
      lineage,
      mainAreaLineage: lineage,
      ...(includeCollected ? { collected } : {})
    }
  };
}

/** 업체마다 주로 낸 지역이다. null은 서버가 정하지 못한 업체다(넣은 공고가 적거나 한 시군구로 모이지 않음). */
const AREAS = [
  '경남/양산시',
  '경남/김해시',
  '부산/해운대구',
  '경남/창원시',
  null,
  '경북/경산시',
  '대구/달서구',
  '경남/양산시',
  '울산/남구',
  '경기/고양시',
  '광주/북구',
  '경남/김해시'
] as const;

function areaOf(index: number) {
  const label = AREAS[index % AREAS.length] ?? null;
  return label === null
    ? null
    : {
        codeValueId: String(7600 + index),
        code: String(15600 + index),
        scheme: 'eat:eligibility-area',
        label
      };
}

/** `영푸드`로 찾으면 이름이 똑같은 업체 열한 곳과 이름에 든 업체 하나다(시안 core9 firm-search 표본과 같은 꼴). */
const SAME_NAMES = [...Array.from({ length: 11 }, () => '영푸드'), '(주)영푸드시스템'];

const SEARCH_NAMES = [
  '가람',
  '가람축산',
  '가람푸드',
  '가람유통',
  '가람식품',
  '가람상회',
  '새가람',
  '가람미트',
  '가람농산',
  '가람수산',
  '가람마트',
  '한가람'
];

/**
 * 이름에 `가람`이 든 업체다. 서버와 같은 순서 — 상호가 검색어와 똑같은 업체 먼저, 그다음 마지막 투찰이 늦은 순 — 로 낸다(#1005 업체 찾기 안내
 * 문장과 맞춘다). 넣은 공고 수는 순서와 상관없이 흩는다.
 */
function searchRows(q: string, withArea = false) {
  const names = q.includes('가람') ? SEARCH_NAMES : q.includes('영푸드') ? SAME_NAMES : [];
  const random = seeded(77);
  return names
    .map((name, index) => ({
      supplierPartyId:
        index === 1 && names === SEARCH_NAMES ? FIXTURE_FIRM_ID : String(5000 + index),
      name,
      sameName: name === q,
      ...(withArea ? { mainArea: areaOf(index) } : {}),
      lastBidAt: new Date(
        Date.UTC(2026, 11, 11, 1) - index * (names === SAME_NAMES ? 6 : 2) * 86_400_000
      )
        .toISOString()
        .replace('.000Z', 'Z'),
      recent: {
        auctionCount: 20 + Math.floor(random() * 400),
        wonCount: Math.floor(random() * 14),
        topOrganization: {
          organizationId: '41',
          name: SCHOOLS[index % SCHOOLS.length] ?? '',
          type: 'school'
        }
      }
    }))
    .toSorted(
      (left, right) =>
        Number(right.sameName) - Number(left.sameName) ||
        Date.parse(right.lastBidAt) - Date.parse(left.lastBidAt)
    );
}

/** 머리 찾기 업체 묶음(#1005)이다. 업체 찾기 첫 쪽의 앞 다섯 줄과 전체 수다. */
export function headSearchFirms(q: string) {
  const rows = searchRows(q);
  return { state: 'ready' as const, rows: rows.slice(0, 5), totalCount: rows.length };
}

export function firmResponse(request: Request): Response | null {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.pathname === firmV1Operations.searchFirms.openApiPath) {
    const q = (url.searchParams.get('q') ?? '').trim();
    // 오늘 검색 횟수를 다 쓴 계정을 흉내 낸다(429).
    if (q === '횟수끝') return problem(429);
    const include = url.searchParams.getAll('include');
    const withArea = include.includes('main-area');
    const rows = searchRows(q, withArea);
    return Response.json(
      firmSearchV1ResponseSchema.parse({
        state: 'ready',
        rows,
        sameNameCount: rows.filter((row) => row.sameName).length,
        totalCount: rows.length,
        nextCursor: null,
        quota: { day: '2026-12-16', used: 12, limit: 100 },
        meta: {
          asOf: AS_OF,
          lineage,
          ...(withArea ? { mainAreaLineage: lineage } : {}),
          ...(include.includes('collected') ? { collected } : {})
        }
      })
    );
  }
  const bids = BIDS_PATTERN.exec(url.pathname);
  if (bids !== null) {
    if (bids[1] !== FIXTURE_FIRM_ID) return problem(404);
    return Response.json(
      firmBidsV1ResponseSchema.parse({
        state: 'ready',
        scope: profileBody(false).scope,
        rows: BIDS,
        totalCount: BIDS.length,
        nextCursor: null,
        meta: { asOf: AS_OF, window: { fromMonth: '2025-12', throughMonth: '2026-11' }, lineage }
      })
    );
  }
  const profile = PROFILE_PATTERN.exec(url.pathname);
  if (profile !== null) {
    if (profile[1] !== FIXTURE_FIRM_ID) return problem(404);
    const include = url.searchParams.getAll('include');
    return Response.json(
      firmProfileV1ResponseSchema.parse(
        profileBody(include.includes('top-details'), include.includes('collected'))
      )
    );
  }
  return null;
}
