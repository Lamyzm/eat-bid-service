/**
 * @module 책임: 랜딩 그림(eaT 화면·eatbid 창·공고 상세)에 들어가는 지어낸 예시 값을 한 곳에 둔다. 그림 여러 장(첫 화면·세 단계 무대·결과
 * 확인·여러 사업장)이 같은 업체·같은 금액을 보여야 하므로 값은 여기서만 고친다. 실제 업체·기관 이름을 쓰지 않으려고 이름은 기호(○○·□□)로 가린다(#478).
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

/**
 * 세 단계 무대 첫 장 '넣을 공고' 그림의 줄이다. 첫 줄은 첫 화면 공고와 같다. 사업장 이름은 기호로 가린다.
 */
export const WORK_ROWS = [
  { deadline: '10:00', school: OPEN_AUCTION.organization, item: '축산물', base: OPEN_AUCTION.baseAmount, firm: EXAMPLE_FIRM },
  { deadline: '11:00', school: '△△중학교', item: '수산물', base: '4,380,000원', firm: '△△수산' },
  { deadline: '11:30', school: '□□고등학교', item: '농산물', base: '12,640,000원', firm: '□□농산' },
  { deadline: '13:00', school: '◇◇유치원', item: '공산품', base: '1,920,000원', firm: '△△수산' },
  { deadline: '14:00', school: '☆☆초등학교', item: '축산물', base: '6,050,000원', firm: EXAMPLE_FIRM }
] as const;

/** 세 단계 무대 둘째 장 '사업장마다 다른 eatbid 값' 그림의 줄이다. 첫 줄은 첫 화면 값과 같다. */
export const VALUE_ROWS = [
  { firm: EXAMPLE_FIRM, school: OPEN_AUCTION.organization, item: '축산물', value: OPEN_AUCTION.valuePercent },
  { firm: '△△수산', school: '△△중학교', item: '수산물', value: '90.204%' },
  { firm: '□□농산', school: '□□고등학교', item: '농산물', value: '90.087%' },
  { firm: '△△수산', school: '◇◇유치원', item: '공산품', value: '89.962%' }
] as const;

/** '결과 확인' 구역의 시간 줄이다. 개찰부터 명단이 뜨기까지는 eaT 실측 가운데(개찰 뒤 21~24분, 2026-10-10)에 맞춘다. */
export const RESULT_EVENTS = [
  { time: '10:00', title: '개찰', detail: `${OPEN_AUCTION.organization} 축산물`, mark: null },
  { time: '10:22', title: '명단 공개', detail: '참가 38곳의 금액과 순위', mark: null },
  { time: '10:22', title: EXAMPLE_FIRM, detail: `eatbid 값과 같게 넣음 · ${OPEN_AUCTION.valuePercent}`, mark: '1위' },
  { time: '10:23', title: '다음 공고', detail: '11:00 마감 3건의 eatbid 값이 나와 있어요', mark: null }
] as const;

/** '사업장이 여러 곳이라면' 구역의 사업장 줄이다. 지역은 시도와 가린 시군구만 쓴다. */
export const FIRM_ROWS = [
  { firm: EXAMPLE_FIRM, area: '경기 ○○시', today: '오늘 3건' },
  { firm: '△△수산', area: '충남 ○○군', today: '오늘 2건' },
  { firm: '□□농산', area: '전북 ○○시', today: '오늘 4건' },
  { firm: '◇◇유통', area: '경북 ○○시', today: '오늘 1건' },
  { firm: '☆☆푸드', area: '부산 ○○구', today: '오늘 2건' }
] as const;

/** 위 다섯 곳 밖에 더 등록한 사업장 수다. 시안 기준 계정당 10곳 넘게 둔다(2026-12 사장님). */
export const MORE_FIRMS = 7;
