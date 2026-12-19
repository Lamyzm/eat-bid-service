/**
 * 오늘 수집 시험 표본이다. 2026-12-11(목) 10:40 KST에 연 화면을 본뜬다 — 07:00 정리 회차 하나, 07:10부터 10분마다 새 공고 회차, 30분마다
 * 개찰 결과 회차. 단위 시험과 e2e fixture 서버가 함께 쓴다.
 */
import { Temporal } from '@eatbid/domain';
import {
  intakeTodayV1ResponseSchema,
  type IntakeTodayNoticeRow,
  type IntakeTodayResultRow,
  type IntakeTodayRun,
  type IntakeTodayV1Response
} from '@eatbid/contracts/api/v1/intake';

export const TODAY = '2026-12-11';
/** 10:40 KST. */
export const TODAY_AS_OF = '2026-12-11T01:40:00Z';

const kst = (clock: string) => {
  const [hour = 0, minute = 0] = clock.split(':').map(Number);
  const utc = (hour + 24 - 9) % 24;
  const day = hour < 9 ? '2026-12-10' : TODAY;
  return `${day}T${String(utc).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;
};

const runId = (lane: number, index: number) =>
  `0000000${lane}-0000-4000-8000-${String(index).padStart(12, '0')}`;

const ref = (id: string, code: string, label: string) => ({
  codeValueId: id,
  code,
  scheme: 'eat.notice-region',
  label
});

export const TODAY_SIDOS = [
  { id: '11', code: '11', label: '서울', shape: 'seoul' },
  { id: '26', code: '26', label: '부산', shape: 'busan' },
  { id: '27', code: '27', label: '대구', shape: 'daegu' },
  { id: '28', code: '28', label: '인천', shape: 'incheon' },
  { id: '30', code: '30', label: '대전', shape: 'daejeon' },
  { id: '31', code: '31', label: '울산', shape: 'ulsan' },
  { id: '36', code: '36', label: '세종', shape: 'sejong' },
  { id: '41', code: '41', label: '경기', shape: 'gyeonggi' },
  { id: '42', code: '42', label: '강원', shape: 'gangwon' },
  { id: '43', code: '43', label: '충북', shape: 'north-chungcheong' },
  { id: '44', code: '44', label: '충남', shape: 'south-chungcheong' },
  { id: '45', code: '45', label: '전북', shape: 'north-jeolla' },
  { id: '46', code: '46', label: '전남', shape: 'south-jeolla' },
  { id: '29', code: '29', label: '광주', shape: 'gwangju' },
  { id: '47', code: '47', label: '경북', shape: 'north-gyeongsang' },
  { id: '48', code: '48', label: '경남', shape: 'south-gyeongsang' },
  { id: '50', code: '50', label: '제주', shape: 'jeju' }
] as const;

type SidoId = (typeof TODAY_SIDOS)[number]['id'];
const sidoRef = (id: SidoId) => {
  const sido = TODAY_SIDOS.find((entry) => entry.id === id)!;
  return ref(sido.id, sido.code, sido.label);
};

interface Seed {
  readonly id: string;
  readonly school: string;
  readonly sido: SidoId;
  readonly sigungu: string;
  readonly title: string;
  /** eaT 품목 분류 라벨이다. 없으면 줄이 학교만 쓴다. */
  readonly item?: string;
}

/** 같은 학교는 같은 기관 id다 — 화면이 같은 학교 줄을 기관 id로 묶는다. */
const ORGANIZATION_IDS = new Map<string, string>();
const organizationIdOf = (school: string) => {
  const known = ORGANIZATION_IDS.get(school);
  if (known !== undefined) return known;
  const id = String(9001 + ORGANIZATION_IDS.size);
  ORGANIZATION_IDS.set(school, id);
  return id;
};

const base = (seed: Seed, run: string | null, runRowCount: number, arrivedAt: string) => ({
  auctionAttemptId: seed.id,
  runId: run,
  runRowCount,
  arrivedAt,
  organization: { organizationId: organizationIdOf(seed.school), label: seed.school },
  title: seed.title,
  itemLabel: seed.item ?? null,
  displayBidNo: `2026${seed.id}-00`,
  region: {
    sido: sidoRef(seed.sido),
    sigungu: ref(`${seed.sido}${seed.id.slice(-2)}`, `${seed.sido}0`, seed.sigungu)
  },
  floorRate: { value: '88.000', unit: 'percentage-points' }
});

export function noticeRow(
  seed: Seed,
  run: string | null,
  runRowCount: number,
  arrivedAt: string,
  amount: string
): IntakeTodayNoticeRow {
  return {
    ...base(seed, run, runRowCount, arrivedAt),
    baseAmount: { amount: `${amount}.00`, currency: 'KRW' },
    closesAt: kst('17:00'),
    opensAt: kst('17:00')
  } as IntakeTodayNoticeRow;
}

export function resultRow(
  seed: Seed,
  run: string | null,
  runRowCount: number,
  arrivedAt: string,
  winner: { readonly id: string; readonly name: string } | null,
  rate: string | null,
  listCount: number | null
): IntakeTodayResultRow {
  return {
    ...base(seed, run, runRowCount, arrivedAt),
    baseAmount: { amount: '12000000.00', currency: 'KRW' },
    // 명단은 개찰 뒤 21~24분에 공개된다. 받음(build 활성화)이 그보다 앞설 수 없으므로 개찰을 받음 22분 전으로 둔다.
    openedAt: Temporal.Instant.from(arrivedAt).subtract({ minutes: 22 }).toString(),
    winner: winner === null ? null : { supplierPartyId: winner.id, label: winner.name },
    awardedBidRate: rate === null ? null : { value: rate, unit: 'percentage-points' },
    listCount
  } as IntakeTodayResultRow;
}

/** 새 공고 회차: 07:00 정리, 07:10~10:30 10분마다. 07:02·08:40·08:50·09:40·09:50에만 줄이 있다. */
const NOTICE_COUNTS: Readonly<Record<string, number>> = {
  '08:40': 1,
  '08:50': 3,
  '09:40': 1,
  '09:50': 2,
  '10:30': 0
};

export const NOTICE_RUNS: readonly IntakeTodayRun[] = [
  {
    runId: runId(1, 0),
    kind: 'reconcile',
    startedAt: kst('07:00'),
    endedAt: kst('07:02'),
    count: 17
  },
  ...Array.from({ length: 21 }, (_unused, index) => {
    const minute = 7 * 60 + 10 + index * 10;
    const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    return {
      runId: runId(1, index + 1),
      kind: 'poll' as const,
      startedAt: kst(clock),
      endedAt: kst(clock).replace(':00Z', ':40Z'),
      count: NOTICE_COUNTS[clock] ?? 0
    };
  })
];

const noticeRun = (clock: string) =>
  NOTICE_RUNS.find((run) => run.kind === 'poll' && run.startedAt === kst(clock))!.runId;

/** 회차마다 앞 3줄이다. 07:00 정리 회차는 17건 중 3줄만 실린다. */
export const NOTICE_ROWS: readonly IntakeTodayNoticeRow[] = [
  noticeRow(
    {
      id: '7001',
      school: '성지여자고등학교',
      sido: '48',
      sigungu: '창원시',
      title: '2026년 1월 성지여고 급식 식재료'
    },
    noticeRun('09:50'),
    2,
    kst('09:50'),
    '15168893'
  ),
  noticeRow(
    { id: '7002', school: '동천유치원', sido: '31', sigungu: '북구', title: '1월 육류', item: '육류 , 가금류' },
    noticeRun('09:50'),
    2,
    kst('09:50'),
    '1599400'
  ),
  noticeRow(
    { id: '7003', school: '영광재활원', sido: '26', sigungu: '해운대구', title: '1분기 식재료' },
    noticeRun('09:40'),
    1,
    kst('09:40'),
    '59000000'
  ),
  noticeRow(
    { id: '7004', school: '대전신일여자고등학교', sido: '30', sigungu: '중구', title: '수냉동류', item: '수냉동류' },
    noticeRun('08:50'),
    3,
    kst('08:50'),
    '23472400'
  ),
  noticeRow(
    { id: '7005', school: '대전신일여자고등학교', sido: '30', sigungu: '중구', title: '부식류', item: '부식류' },
    noticeRun('08:50'),
    3,
    kst('08:50'),
    '12066140'
  ),
  noticeRow(
    { id: '7006', school: '대전신일여자고등학교', sido: '30', sigungu: '중구', title: '김치류', item: '김치류' },
    noticeRun('08:50'),
    3,
    kst('08:50'),
    '3173500'
  ),
  noticeRow(
    { id: '7007', school: '대전신일여자고등학교', sido: '30', sigungu: '중구', title: '곡류', item: '곡류' },
    noticeRun('08:40'),
    1,
    kst('08:40'),
    '3441100'
  ),
  noticeRow(
    { id: '7008', school: '대전삼육중학교', sido: '30', sigungu: '서구', title: '곡류', item: '곡류' },
    runId(1, 0),
    17,
    kst('07:02'),
    '1951900'
  ),
  noticeRow(
    { id: '7009', school: '대전삼육중학교', sido: '30', sigungu: '서구', title: '냉동류', item: '냉동류' },
    runId(1, 0),
    17,
    kst('07:02'),
    '12791530'
  ),
  noticeRow(
    { id: '7010', school: '대전삼육중학교', sido: '30', sigungu: '서구', title: '부식류', item: '부식류' },
    runId(1, 0),
    17,
    kst('07:02'),
    '20643120'
  )
];

/** `이 회차 17건 · 14건 더`를 누르면 받는 07:00 정리 회차의 나머지 줄 일부다. */
export const RECONCILE_MORE_ROWS: readonly IntakeTodayNoticeRow[] = Array.from(
  { length: 14 },
  (_unused, index) =>
    noticeRow(
      {
        id: String(6900 - index),
        school: `경기 학교 ${index + 1}`,
        sido: '41',
        sigungu: '수원시',
        title: '1월 식재료'
      },
      runId(1, 0),
      17,
      kst('07:02'),
      String(2_000_000 + index * 10_000)
    )
);

export const RESULT_RUNS: readonly IntakeTodayRun[] = [
  { runId: runId(2, 1), kind: 'poll', startedAt: kst('09:08'), endedAt: kst('09:11').replace(':00Z', ':50Z'), count: 4 },
  { runId: runId(2, 2), kind: 'poll', startedAt: kst('09:48'), endedAt: kst('09:51'), count: 0 },
  { runId: runId(2, 3), kind: 'poll', startedAt: kst('10:18'), endedAt: kst('10:21').replace(':00Z', ':50Z'), count: 3 },
  { runId: runId(2, 4), kind: 'poll', startedAt: kst('10:35'), endedAt: kst('10:39'), count: 0 }
];

export const RESULT_ROWS: readonly IntakeTodayResultRow[] = [
  resultRow(
    { id: '8001', school: '김해대곡초등학교', sido: '48', sigungu: '김해시', title: '축산물', item: '축산물' },
    runId(2, 3),
    3,
    kst('10:22'),
    { id: '501', name: '올담축산' },
    '90.0740',
    20
  ),
  resultRow(
    { id: '8002', school: '김해대곡초등학교', sido: '48', sigungu: '김해시', title: '수산물', item: '수산물' },
    runId(2, 3),
    3,
    kst('10:22'),
    { id: '502', name: '거제수산업협동조합' },
    '90.2840',
    14
  ),
  resultRow(
    { id: '8003', school: '김해대곡초등학교', sido: '48', sigungu: '김해시', title: '농공산품', item: '농공산품' },
    runId(2, 3),
    3,
    kst('10:22'),
    { id: '503', name: '용인푸드' },
    '90.0520',
    39
  ),
  resultRow(
    { id: '8004', school: '익산부천중학교', sido: '45', sigungu: '익산시', title: '가금류', item: '가금류' },
    runId(2, 1),
    4,
    kst('09:12'),
    { id: '504', name: '하림유통' },
    '90.3300',
    3
  ),
  resultRow(
    { id: '8005', school: '익산부천중학교', sido: '45', sigungu: '익산시', title: '육류', item: '육류' },
    runId(2, 1),
    4,
    kst('09:12'),
    { id: '505', name: '산정식품' },
    '92.4490',
    6
  ),
  resultRow(
    { id: '8006', school: '익산부천중학교', sido: '45', sigungu: '익산시', title: '수산물', item: '수산물' },
    runId(2, 1),
    4,
    kst('09:12'),
    null,
    null,
    null
  )
];

const SIDO_COUNTS: Readonly<Partial<Record<SidoId, number>>> = {
  '26': 3,
  '27': 1,
  '30': 10,
  '31': 1,
  '41': 5,
  '45': 1,
  '47': 2,
  '48': 1
};

export function todayResponse(
  kind: 'notices' | 'results',
  options: {
    readonly rows?: readonly (IntakeTodayNoticeRow | IntakeTodayResultRow)[];
    readonly runs?: readonly IntakeTodayRun[];
    readonly buildId?: string;
    readonly asOf?: string;
    readonly nextCursor?: string | null;
  } = {}
): IntakeTodayV1Response {
  const rows = options.rows ?? (kind === 'notices' ? NOTICE_ROWS : RESULT_ROWS);
  return intakeTodayV1ResponseSchema.parse({
    kind,
    runs: options.runs ?? (kind === 'notices' ? NOTICE_RUNS : RESULT_RUNS),
    bySido: {
      sidos: TODAY_SIDOS.map((sido) => ({
        sido: sidoRef(sido.id),
        shapeKeys: [sido.shape],
        count:
          kind === 'notices'
            ? (SIDO_COUNTS[sido.id] ?? 0)
            : sido.id === '48'
              ? 3
              : sido.id === '45'
                ? 4
                : 0
      })),
      unknownRegionCount: 0
    },
    rows,
    nextCursor: options.nextCursor ?? null,
    meta: {
      asOf: options.asOf ?? TODAY_AS_OF,
      day: TODAY,
      lineage: {
        buildId: options.buildId ?? (kind === 'notices' ? '41' : '12'),
        sourceReleaseId: null,
        calcVersion: 'intake-today-v1',
        computedAt: TODAY_AS_OF,
        coverage: 'complete',
        regionScheme: 'eat.notice-region'
      },
      calculationVersion: 'intake-today-v1',
      sampleCount: kind === 'notices' ? 24 : 7
    }
  });
}

/**
 * 공고가 한 쪽(20줄)을 넘는 날의 대전 새 공고 줄이다. 무한 스크롤 e2e가 시도 거름 읽기를 두 쪽으로 답할 때 쓴다. 줄마다 회차 하나라
 * `N건 중 M건 더 보기` 줄이 끼지 않는다. 받은 시각은 10:30부터 1분씩 이르다.
 */
export function longDayNoticeRows(count: number): readonly IntakeTodayNoticeRow[] {
  return Array.from({ length: count }, (_unused, index) =>
    noticeRow(
      {
        id: String(7501 + index),
        school: `대전 학교 ${index + 1}`,
        sido: '30',
        sigungu: '중구',
        title: `1월 식재료 ${index + 1}`
      },
      runId(3, index + 1),
      1,
      Temporal.Instant.from(kst('10:30')).subtract({ minutes: index }).toString(),
      String(1000000 + index * 10000)
    )
  );
}
