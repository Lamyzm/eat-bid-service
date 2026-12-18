/**
 * 심화 분석 내 지역·전국 탭의 합성 표본이다. 경남 숫자는 확정 시안(core9 analysis, 2026-11-24 되감기)의 규모를 따르고 이름은 eaT
 * 참가제한지역 라벨 꼴(`시도/지역`)이다. 김해시·양산시 id는 넣을 공고 표본(`work/__fixtures__/work-board.ts`)과 같아 열린 공고 줄이
 * 그 지역에 붙는다. 사업장 id는 계정마다 다르게 받아 지역마다 넣을 수 있는 사업장을 나눈다.
 */
import type {
  AreaDistributionV1Response,
  AreaMeta,
  AreaSummaryV1Response,
  NationalAreaRow,
  NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';
import type {
  MyAreaRecordV1Response,
  MyAreasOverviewV1Response
} from '@eatbid/contracts/api/v1/me';

type Period = '12m' | '6m';

const SCHEME = 'eat:eligibility-area' as const;
const ref = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: SCHEME,
  label
});
const pp = (value: string) => ({ value, unit: 'percentage-points' as const });

/** [id, 코드, 라벨, 12달 공고, 낙찰 값 가운데(null은 표본 모자람), 보통 참여] */
type AreaSeed = readonly [string, string, string, number, string | null, string];

const GYEONGNAM_WHOLE: AreaSeed = ['4900', '15000', '경남/전체', 1765, '0.1140', '14'];
export const GIMHAE_ID = '4901';
export const YANGSAN_ID = '4903';
const CHANGWON_ID = '4904';

const GYEONGNAM: readonly AreaSeed[] = [
  [GIMHAE_ID, '15653', '경남/김해시', 1988, '0.0360', '68'],
  [YANGSAN_ID, '15655', '경남/양산시', 1248, '0.0430', '51'],
  [CHANGWON_ID, '15651', '경남/창원시', 4408, '0.0320', '86'],
  ['4905', '15652', '경남/진주시', 786, '0.1110', '17'],
  ['4906', '15656', '경남/사천시', 741, '0.1450', '16'],
  ['4907', '15657', '경남/거제시', 537, '0.3200', '7'],
  ['4908', '15654', '경남/통영시', 505, '0.3030', '7'],
  ['4909', '15660', '경남/고성군', 435, '0.3020', '7'],
  ['4910', '15665', '경남/하동군', 130, '0.1990', '14'],
  ['4911', '15664', '경남/남해군', 35, null, '9']
];

/** [시도 id, 시도 전체 코드, 시도 이름, 도형 키, 공고, 사분위, 보통 참여, 시군구 둘] */
type SidoSeed = readonly [
  string,
  string,
  string,
  readonly string[],
  number,
  number,
  string,
  readonly AreaSeed[]
];

const SIDOS: readonly SidoSeed[] = [
  [
    '4000',
    '41000',
    '경기',
    ['gyeonggi'],
    29236,
    4,
    '13',
    [
      ['4001', '41110', '경기/수원시', 2410, '0.0810', '15'],
      ['4002', '41130', '경기/성남시', 1830, '0.0920', '12']
    ]
  ],
  [
    '1800',
    '18000',
    '전남광주',
    ['gwangju', 'south-jeolla'],
    18764,
    4,
    '19',
    [
      ['1801', '18110', '전남광주/광주광역시', 4120, '0.0640', '24'],
      ['1802', '18130', '전남광주/순천시', 1270, '0.0950', '17']
    ]
  ],
  [
    '1000',
    '01000',
    '서울',
    ['seoul'],
    16496,
    4,
    '22',
    [
      ['1001', '01110', '서울/강남구', 1310, '0.0550', '28'],
      ['1002', '01140', '서울/송파구', 1120, '0.0610', '25']
    ]
  ],
  [
    '1200',
    '12000',
    '전북',
    ['north-jeolla'],
    16352,
    3,
    '6',
    [
      ['1201', '12110', '전북/전주시', 3180, '0.3840', '6'],
      ['1202', '12130', '전북/익산시', 1460, '0.4010', '5']
    ]
  ],
  [
    '2100',
    '21000',
    '부산',
    ['busan'],
    14723,
    3,
    '160',
    [
      ['2101', '21110', '부산/해운대구', 1480, '0.0160', '170'],
      ['2102', '21130', '부산/사하구', 1220, '0.0170', '155']
    ]
  ],
  ['4900', '15000', '경남', ['south-gyeongsang'], 10882, 3, '60', GYEONGNAM],
  [
    '2200',
    '22000',
    '대구',
    ['daegu'],
    9312,
    3,
    '157',
    [['2201', '22110', '대구/달서구', 1650, '0.0150', '161']]
  ],
  [
    '2500',
    '25000',
    '대전',
    ['daejeon'],
    8724,
    2,
    '38',
    [['2501', '25110', '대전/유성구', 1560, '0.0960', '40']]
  ],
  [
    '2300',
    '23000',
    '인천',
    ['incheon'],
    7860,
    2,
    '38',
    [['2301', '23110', '인천/남동구', 1240, '0.0500', '39']]
  ],
  [
    '1600',
    '16000',
    '경북',
    ['north-gyeongsang'],
    4378,
    2,
    '13',
    [['1601', '16110', '경북/포항시', 820, '0.3220', '12']]
  ],
  [
    '3200',
    '32000',
    '강원',
    ['gangwon'],
    3664,
    2,
    '6',
    [['3201', '32110', '강원/춘천시', 610, '0.2330', '6']]
  ],
  [
    '2600',
    '26000',
    '울산',
    ['ulsan'],
    2255,
    1,
    '34',
    [['2601', '26110', '울산/남구', 540, '0.0690', '35']]
  ],
  [
    '3900',
    '39000',
    '제주',
    ['jeju'],
    1931,
    1,
    '4',
    [['3901', '39110', '제주/제주시', 1210, '0.4080', '4']]
  ],
  ['3300', '33000', '충북', ['north-chungcheong'], 345, 1, '7', []],
  ['3400', '34000', '충남', ['south-chungcheong'], 288, 1, '2', []],
  ['2900', '29000', '세종', ['sejong'], 72, 1, '8', []]
];

const scale = (count: number, period: Period) => (period === '12m' ? count : Math.round(count / 2));

function figure(median: string | null, count: number) {
  return median === null || count < 50
    ? { kind: 'too-few' as const, count }
    : { kind: 'value' as const, value: pp(median), count };
}

function participants(value: string, count: number) {
  return count < 50
    ? { kind: 'too-few' as const, count }
    : { kind: 'value' as const, value, count };
}

function areaRow(
  [id, code, label, count, median, part]: AreaSeed,
  period: Period
): NationalAreaRow {
  const n = scale(count, period);
  return {
    area: ref(id, code, label),
    auctionCount: n,
    aboveFloorPp: figure(median, n),
    participants: participants(part, n),
    awardedCount: n
  };
}

/** 시도 낙찰 값 가운데(%p)다. core9 전국 표의 값이다. 세종은 가운데를 내지 않는다. */
const SIDO_MEDIANS: Readonly<Record<string, string | null>> = {
  경기: '0.0890',
  전남광주: '0.0850',
  서울: '0.0590',
  전북: '0.3840',
  부산: '0.0160',
  경남: '0.0560',
  대구: '0.0150',
  대전: '0.0960',
  인천: '0.0500',
  경북: '0.3220',
  강원: '0.2330',
  울산: '0.0690',
  제주: '0.4080',
  충북: '0.2790',
  충남: '7.7430',
  세종: null
};

export function areaMeta(period: Period, sampleCount: number): AreaMeta {
  return {
    lineage: {
      buildId: '5284',
      sourceReleaseId: '0b8f3c2e-4d1a-4c6e-9f2b-7a5d3e1c9b04',
      calcVersion: 'eligibility-round-1',
      computedAt: '2026-11-23T22:40:00Z',
      coverage: 'complete',
      regionScheme: 'eat:eligibility-area'
    },
    period: {
      period,
      fromKst: period === '12m' ? '2025-11-25' : '2026-05-25',
      throughKst: '2026-11-24'
    },
    calculationVersion: 'area-market-1',
    sampleCount
  };
}

export function nationalAreasFixture(period: Period = '12m'): NationalAreasV1Response {
  const sidos = SIDOS.map(([id, code, name, shapeKeys, count, quartile, part, areas]) => {
    const n = scale(count, period);
    const whole = id === GYEONGNAM_WHOLE[0] ? areaRow(GYEONGNAM_WHOLE, period) : null;
    return {
      sido: ref(id, code, `${name}/전체`),
      shapeKeys: [...shapeKeys],
      auctionCount: n,
      quartile,
      participants: participants(part, n),
      whole,
      areas: areas.map((seed) => areaRow(seed, period)),
      awarded: { count: n, quartile, aboveFloorPp: figure(SIDO_MEDIANS[name] ?? null, n) }
    };
  });
  const total = sidos.reduce((sum, sido) => sum + sido.auctionCount, 0);
  return { sidos, ungrouped: [], meta: areaMeta(period, total), awardedCount: total };
}

const SEED_BY_ID = new Map(
  [GYEONGNAM_WHOLE, ...SIDOS.flatMap((sido) => sido[7])].map((seed) => [seed[0], seed])
);

function reference(id: string) {
  const seed = SEED_BY_ID.get(id);
  if (seed === undefined) return null;
  return {
    area: ref(seed[0], seed[1], seed[2]),
    sido: ref(
      `${seed[0].slice(0, 2)}00`,
      `${seed[1].slice(0, 2)}000`,
      `${seed[2].split('/')[0]}/전체`
    ),
    wholeSido: seed[0].endsWith('00')
  };
}

/**
 * 계정 사업장마다 넣는 지역이다. 첫 사업장은 김해시·양산시·경남 전체, 나머지는 번갈아 김해시·양산시, 셋째부터는 창원시도 넣는다 — 사업장
 * 1곳·3곳·10곳 계정에서 지역 수와 사업장 수가 함께 달라진다.
 */
function areaBusinesses(businessIds: readonly string[]): ReadonlyMap<string, readonly string[]> {
  const map = new Map<string, string[]>();
  const add = (area: string, business: string) =>
    map.set(area, [...(map.get(area) ?? []), business]);
  businessIds.forEach((business, index) => {
    if (index === 0) {
      add(GIMHAE_ID, business);
      add(YANGSAN_ID, business);
      add(GYEONGNAM_WHOLE[0], business);
      return;
    }
    add(index % 2 === 1 ? GIMHAE_ID : YANGSAN_ID, business);
    if (index >= 2) add(CHANGWON_ID, business);
  });
  return map;
}

const OPEN_COUNT: Readonly<Record<string, number>> = { [GIMHAE_ID]: 6, [YANGSAN_ID]: 3 };

export function myAreasOverviewFixture(
  businessIds: readonly string[],
  period: Period = '12m'
): MyAreasOverviewV1Response {
  const byArea = areaBusinesses(businessIds);
  const areas = [...byArea.entries()].flatMap(([id, ids]) => {
    const seed = SEED_BY_ID.get(id);
    const areaReference = reference(id);
    if (seed === undefined || areaReference === null) return [];
    const n = scale(seed[3], period);
    return [
      {
        reference: areaReference,
        auctionCount: n,
        aboveFloorPp: figure(seed[4], n),
        openCount: OPEN_COUNT[id] ?? 0,
        businessIds: [...ids]
      }
    ];
  });
  const { sampleCount: _unused, ...meta } = areaMeta(period, 0);
  return {
    businesses: businessIds.map((businessId) => ({ businessId, areaSource: 'past-bids' as const })),
    areas: areas.toSorted((a, b) => b.auctionCount - a.auctionCount),
    meta
  };
}

export function areaSummaryFixture(
  id: string,
  period: Period = '12m'
): AreaSummaryV1Response | null {
  const seed = SEED_BY_ID.get(id);
  const area = reference(id);
  if (seed === undefined || area === null) return null;
  const n = scale(seed[3], period);
  const bands = [
    ['under-5m', '0', '5000000'],
    ['5m-10m', '5000000', '10000000'],
    ['10m-30m', '10000000', '30000000'],
    ['30m-50m', '30000000', '50000000'],
    ['50m-plus', '50000000', null]
  ] as const;
  return {
    area,
    summary: {
      auctionCount: n,
      organizationCount: Math.max(1, Math.round(n / 9)),
      aboveFloorPp: figure(seed[4], n),
      participants: participants(seed[5], n),
      belowFloor:
        n < 50
          ? { kind: 'too-few', count: n }
          : {
              kind: 'value',
              value: { value: '0.453200', unit: 'ratio' },
              belowFloorBidCount: n * 20,
              bidCount: n * 44,
              count: n
            },
      jointAreaCount: Math.round(n / 5),
      withWholeSidoCount: Math.round(n / 8)
    },
    facets: {
      periods: [
        { period: '12m', count: seed[3] },
        { period: '6m', count: Math.round(seed[3] / 2) }
      ],
      awardMethods: [],
      floorRates: [],
      items: [],
      baseAmountBands: bands.map(([band, min, max], index) => ({
        band,
        min: { amount: `${min}.00`, currency: 'KRW' as const },
        max: max === null ? null : { amount: `${max}.00`, currency: 'KRW' as const },
        applied: false,
        ifToggled: Math.round(n / (index + 2))
      }))
    },
    meta: areaMeta(period, n)
  };
}

/** 하한선 바로 위에 몰리고 오른쪽으로 길게 끄는 꼴이다(시안 김해시 분포). 0.05%p 칸 스무 개 + 넓은 칸 셋. */
const SHAPE = [
  0.31, 0.17, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018, 0.015, 0.013, 0.011, 0.01, 0.009,
  0.008, 0.007, 0.006, 0.005, 0.005
] as const;

const four = (value: number) => value.toFixed(4);

export function areaDistributionFixture(
  id: string,
  period: Period = '12m'
): AreaDistributionV1Response | null {
  const seed = SEED_BY_ID.get(id);
  const area = reference(id);
  if (seed === undefined || area === null) return null;
  const n = scale(seed[3], period);
  const meta = areaMeta(period, n);
  if (n < 50) return { area, tooFew: true, bins: [], months: [], meta };
  const bins = [
    { fromPp: null, toPp: pp('0.0000'), count: Math.round(n * 0.01) },
    ...SHAPE.map((share, index) => ({
      fromPp: pp(four(index * 0.05)),
      toPp: pp(four((index + 1) * 0.05)),
      count: Math.round(n * share)
    })),
    { fromPp: pp('1.0000'), toPp: pp('2.0000'), count: Math.round(n * 0.03) },
    { fromPp: pp('2.0000'), toPp: pp('5.0000'), count: Math.round(n * 0.02) },
    { fromPp: pp('5.0000'), toPp: null, count: Math.round(n * 0.01) }
  ];
  return { area, tooFew: false, bins, months: [], meta };
}

/** 사업장마다 넣은 공고 수다. 첫 사업장이 가장 많이 넣고 하한미달도 섞인다. */
export function myAreaRecordFixture(
  id: string,
  businessIds: readonly string[],
  period: Period = '12m'
): MyAreaRecordV1Response | null {
  const area = reference(id);
  if (area === null) return null;
  const entered = areaBusinesses(businessIds).get(id) ?? [];
  const rows = entered.map((businessId, index) => {
    const count = Math.max(2, 21 - index * 4);
    const bids = Array.from({ length: count }, (_unused, bid) => ({
      auctionId: String(80_000 + index * 100 + bid),
      openedAt: `2026-11-${String(Math.max(1, 23 - bid)).padStart(2, '0')}T01:00:00Z`,
      aboveFloorPp: bid % 7 === 6 ? null : pp(four(((bid % 5) - 1.5) * 0.03)),
      won: bid === 3
    }));
    return { businessId, enteredCount: count, wonCount: 1, bids };
  });
  return {
    area,
    rows,
    meta: areaMeta(
      period,
      rows.reduce((sum, row) => sum + row.enteredCount, 0)
    )
  };
}
