/**
 * @module 책임: 랜딩 그림(eaT 화면·eatbid 창·공고 상세)에 들어가는 지어낸 예시 값을 한 곳에 둔다. 그림 여러 장이 같은 업체·같은
 * 금액을 보여야 하므로 값은 여기서만 고친다. 실제 업체·기관 이름을 쓰지 않으려고 이름은 기호(○○·□□)로 가린다(#478).
 *
 * 넣을 금액은 확장·서버와 같은 규칙인 올림(기초금액 × 비율)이다(28,126,000 × 89.412% = 25,148,019.12 → 25,148,020). 내림하면 확장이
 * '기초금액이 다르다'로 판정해 넣기 단추를 그리지 않는 장면이 된다. 비율을 바꾸면 금액도 다시 계산한다.
 */

/** 이 예시의 사업장(확장 창 머리와 공고 상세 '내 사업장'에 같이 쓴다). */
export const EXAMPLE_FIRM = '○○축산';

/** 투찰 전 공고 — 확장이 값을 띄우는 eaT 공고 상세. */
export const OPEN_AUCTION = {
  organization: '○○초등학교',
  title: '○○초등학교 2027년 1월 축산물 구매',
  baseAmount: '28,126,000원',
  floorRate: '90%',
  deadline: '2026년 12월 15일 10:00',
  valuePercent: '89.412%',
  valueWon: '25,148,020원',
  /** eaT 입찰금액 칸에 들어가는 글자(원 단위 숫자, 단위 없음). */
  fieldDigits: '25,148,020'
} as const;

/** eaT 입찰공고 목록 그림의 줄. 첫 줄이 고른 공고다. */
export const EAT_LIST_ROWS = [
  { title: OPEN_AUCTION.title, deadline: '12월 15일 10:00' },
  { title: '△△중학교 2027년 1월 축산물 구매', deadline: '12월 15일 14:00' },
  { title: '□□유치원 2027년 1월 육류 구매', deadline: '12월 16일 10:00' },
  { title: '◇◇고등학교 2027년 1월 축산물 구매', deadline: '12월 16일 11:00' }
] as const;

/** 확장 창 아래 계정 줄의 가린 메일 주소. */
export const EXAMPLE_ACCOUNT = 'ceo***@gmail.com';

/** 개찰이 끝난 공고 — 사이트 공고 상세 그림. */
export const CLOSED_AUCTION = {
  organization: '○○초등학교',
  title: '2026년 12월 축산물 구매',
  phase: '개찰 끝 · 2026-12-01(화) 11:00',
  winner: '□□푸드',
  winningPercent: '89.231%',
  floorLine: '89.124%',
  belowFloorCount: '3곳',
  participation: '참여 23곳 · 하한 위 20곳',
  facts: [
    { label: '마감', value: '2026-11-30(월) 18:00' },
    { label: '개찰', value: '2026-12-01(화) 11:00' },
    { label: '기초금액', value: '27,480,000원' },
    { label: '하한율', value: '90%' },
    { label: '품목', value: '육류' },
    { label: '공고번호', value: 'E000000-000000-0' }
  ],
  ours: { percent: '89.398%', gap: '낙찰과 차이 0.167%p' },
  mine: { percent: '89.610%', gap: '낙찰과 차이 0.379%p' },
  // 예시 성적은 두 값을 같게 둔다. 지어낸 숫자로 한쪽이 더 딴 것처럼 보이면 홍보 화면에서는 실적 주장으로 읽힌다.
  record: { window: '최근 3개월 낙찰 · 공고 18건 중', ours: '3건', mine: '3건' }
} as const;

/**
 * '값이 놓인 자리' 그림의 가로 위치(%). 축은 88.95%~89.75%이고 위치 = (값 − 88.95) / 0.80이다. 값을 바꾸면 함께 바꾼다.
 */
export const PLACE_CHART = {
  floorAt: 21.75,
  rows: [
    { key: 'win', label: '낙찰 값', firm: null, value: '89.231%', at: 35.12 },
    { key: 'ours', label: 'eatbid 값', firm: EXAMPLE_FIRM, value: '89.398%', at: 56 },
    { key: 'mine', label: '내 값', firm: EXAMPLE_FIRM, value: '89.610%', at: 82.5 }
  ]
} as const;

export type RosterRow = {
  readonly rank: string;
  readonly firm: string;
  readonly percent: string;
  readonly won: string;
  readonly result: string;
  readonly gap: string;
  readonly mine?: boolean;
};

/** 하한선 아래(하한미달) 줄. 개찰 순위가 없다. */
export const ROSTER_BELOW: readonly RosterRow[] = [
  { rank: '–', firm: '△△식품', percent: '89.050%', won: '24,470,940', result: '하한미달', gap: '' },
  { rank: '–', firm: '▷▷유통', percent: '89.081%', won: '24,479,458', result: '하한미달', gap: '' },
  { rank: '–', firm: '◁◁푸드', percent: '89.110%', won: '24,487,428', result: '하한미달', gap: '' }
];

/** 하한선 위 줄(개찰 순위 1~7위). 나머지 순위는 접힌 줄 하나로 둔다. */
export const ROSTER_ABOVE: readonly RosterRow[] = [
  { rank: '1', firm: '□□푸드', percent: '89.231%', won: '24,520,678', result: '낙찰', gap: '–' },
  {
    rank: '2',
    firm: '◇◇축산',
    percent: '89.305%',
    won: '24,541,014',
    result: '하한 위',
    gap: '+0.074%p'
  },
  {
    rank: '3',
    firm: '☆☆유통',
    percent: '89.352%',
    won: '24,553,929',
    result: '하한 위',
    gap: '+0.121%p'
  },
  {
    rank: '4',
    firm: '▽▽식품',
    percent: '89.420%',
    won: '24,572,616',
    result: '하한 위',
    gap: '+0.189%p'
  },
  {
    rank: '5',
    firm: '◎◎축산',
    percent: '89.477%',
    won: '24,588,279',
    result: '하한 위',
    gap: '+0.246%p'
  },
  {
    rank: '6',
    firm: '♤♤푸드',
    percent: '89.520%',
    won: '24,600,096',
    result: '하한 위',
    gap: '+0.289%p'
  },
  {
    rank: '7',
    firm: EXAMPLE_FIRM,
    percent: '89.610%',
    won: '24,624,828',
    result: '하한 위',
    gap: '+0.379%p',
    mine: true
  }
];

export const ROSTER_FOLDED = '개찰 순위 8~20위 13곳';
