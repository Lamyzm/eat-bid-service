/**
 * @module 책임: 로그인 화면 그림 세 장면이 쓰는 고정 집계값과 그 글을 한곳에 둔다. 값은 요청마다 읽지 않는다 — 로그인하지 않은 사람에게 여는 조회를
 * 만들지 않고, 기간을 글에 적어 언제의 값인지 화면이 스스로 말한다.
 *
 * 출처(센 날 2026-12-25, 운영 DB 읽기 전용): `mart.org_round_summary` build 5859와 `core.bid_submission`. 2025-12-01~2026-11-30(KST)에 개찰해
 * 낙찰이 정해진 전국 공고 142,082건과 그 투찰 8,514,842건이다. 오전 11시 정각 개찰은 59,656건(42.0%)이다.
 * 유찰까지 더한 전체 개찰은 158,852건이고 이 화면은 쓰지 않는다. 다시 셀 때는 세 수와 아래 분포를 함께 바꾼다.
 *
 * 로그인하지 않은 사람도 받는 파일이다. 여기에는 이미 공개된 건수와 개찰 시각만 두고, 투찰을 분석한 결과는 글로도 그림으로도 두지 않는다.
 */

/**
 * 개찰 시각 분포다. 시계 12시 자리부터 30분씩 스물네 칸이고, 앞 열두 칸은 오후(12:00~17:30), 뒤 열두 칸은 오전(06:00~11:30)이다. 18시부터 다음 날
 * 6시 사이의 222건은 자리가 없어 뺐다.
 */
export const OPENINGS_BY_HALF_HOUR = [
  3835, 252, 5929, 203, 4723, 300, 5260, 557, 2644, 240, 396, 82, 5, 15, 159, 26, 1473, 749, 13_565,
  1038, 38_006, 1433, 60_274, 696
] as const;

/** 가장 긴 막대인 오전 11시 칸이다. */
export const ELEVEN_O_CLOCK = 22;

/** 전국 지도를 네모 293개로 그린 것이다. 글자 하나가 한 칸이고 `o`와 `#`는 이웃한 시도를 가르는 두 농도, `.`은 빈칸이다. */
export const KOREA_DOTS = [
  '.............o',
  '........ooooooo',
  '......ooooooooo',
  '.......ooooooooo',
  '....o.oooooooooo',
  '....ooo#ooooooooo',
  '.....###oooooooooo',
  '....o.oooooooooooo',
  '......ooooo##oooooo',
  '....oooooo#####oooo',
  '...oooooo#####ooooo',
  '....ooooo##oooooooo',
  '.....oooo##oooooooo',
  '.....oooo###ooooooo',
  '.....oo#oo##ooooooo',
  '......######ooooooo',
  '.....########oooooo',
  '.....##########o###',
  '....o#oo##########',
  '....oo#ooo########',
  '....ooooooo######',
  '...oooooooo####',
  '....ooooooo',
  '...oooo.oo',
  '...o.o',
  '',
  '',
  '',
  '.....oo',
  '....ooo',
  '....oo'
] as const;

export interface ReplayScene {
  /** 장면의 색을 CSS가 고르는 이름이다. */
  readonly id: 'opening' | 'winner' | 'nation';
  /** 장면이 옆 칸에 서 있을 때의 이름이다. */
  readonly name: string;
  /** 줄이 갈라지면 안 되는 덩이로 나눈 제목이다. */
  readonly title: readonly string[];
  /** 넓은 창에서 한 줄에 놓이는 덩이끼리 묶은 설명이다. 좁은 창에서는 덩이 사이에서도 줄이 나뉜다. */
  readonly detail: readonly (readonly string[])[];
  /** 업체와 값이 지어낸 것이면 참이다. 화면이 `예시` 표지를 붙인다. */
  readonly example?: true;
}

const PERIOD = ['2025년 12월~', '2026년 11월'] as const;

/** 낙찰 장면의 지어낸 하한이다. 그림 안 이름표와 글이 함께 쓴다. */
export const EXAMPLE_FLOOR = '89.131%';

export const REPLAY_SCENES: readonly ReplayScene[] = [
  {
    id: 'opening',
    name: '개찰 시각',
    title: ['개찰 100건 중', '42건은', '오전 11시예요'],
    detail: [PERIOD, ['전국 낙찰 공고', '142,082건 중'], ['59,656건']]
  },
  {
    id: 'winner',
    name: '낙찰',
    title: ['예시푸드 낙찰', '89.224%'],
    detail: [
      [`하한 ${EXAMPLE_FLOOR}를`, '넘는'],
      ['투찰 가운데', '가장 낮아요']
    ],
    example: true
  },
  {
    id: 'nation',
    name: '전국 투찰',
    title: ['전국 투찰', '8,514,842건'],
    detail: [PERIOD, ['낙찰 공고', '142,082건']]
  }
];
