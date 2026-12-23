/**
 * @module 책임: 부품 미리보기의 부품 목록 — 주소·이름·한 줄 설명·쓰는 화면·바꿔 볼 상태 — 을 한 곳에 두어, 목록 첫 화면과 부품 화면 머리가 같은
 * 이름을 쓰게 한다(#1177).
 */
import type { Route } from 'next';

export type PreviewSwitchKey = 'nf' | 'state' | 'long' | 'fig' | 'tile';

export interface PreviewPart {
  readonly href: Route;
  readonly title: string;
  readonly summary: string;
  readonly screens: string;
  /** 이 부품 화면에서 바꿔 볼 상태다. 주소 값으로 바뀌어 같은 주소를 보내면 같은 상태가 열린다. */
  readonly switches: readonly PreviewSwitchKey[];
}

export const PREVIEW_PARTS = [
  {
    href: '/preview/parts/expand-board',
    title: '펼침판',
    summary: '칸 여섯. 칸을 누르면 그 자리에서 커지고 나머지는 옆으로 밀린다',
    screens: '홈 · 결과 · 넣을 공고',
    switches: []
  },
  {
    href: '/preview/parts/expand-board/detail',
    title: '펼침판 · 상세',
    summary: '화면 머리가 있고 칸이 다섯인 판',
    screens: '공고 상세',
    switches: []
  },
  {
    href: '/preview/parts/expand-board/states',
    title: '펼침판 · 상태',
    summary: '늦게 오는 칸, 불러오지 못한 칸, 빈 칸, 긴 이름',
    screens: '홈 · 결과 · 공고 상세 · 넣을 공고',
    switches: []
  },
  {
    href: '/preview/parts/stat-cards',
    title: '숫자 카드',
    summary: '홈 머리(흰 카드 한 장·숫자 셋)와 공고 상세(뜻 색조 카드 넷·높이는 자리가 정함)',
    screens: '홈 · 공고 상세',
    switches: ['state', 'nf', 'long', 'fig', 'tile']
  },
  {
    href: '/preview/parts/business-picker',
    title: '사업장 고르기',
    summary: '여러 곳 고르기 — 홈·결과(전체 사업장 기본)와 공고 상세(이 공고에 넣은 곳 먼저)',
    screens: '홈 · 결과 · 공고 상세',
    switches: ['state', 'nf', 'long']
  },
  {
    href: '/preview/parts/panel-heading',
    title: '판 머리',
    summary: '판 제목 20/28 · 보조 글 · `전체 ›`',
    screens: '홈 · 결과 · 공고 상세',
    switches: ['state', 'long']
  },
  {
    href: '/preview/parts/day-heading',
    title: '날짜 머리',
    summary: '날짜로 묶은 목록에서 위에 따라붙는 날짜와 건수',
    screens: '홈 · 결과',
    switches: ['state', 'long']
  },
  {
    href: '/preview/parts/empty-state',
    title: '빈 상태 · 대기 상태',
    summary: '선 아이콘·3D 그림 가운데 덩이, 점선 대기, 읽기 실패',
    screens: '홈 · 결과 · 공고 상세',
    switches: ['long']
  },
  {
    href: '/preview/parts/tooltip',
    title: '툴팁',
    summary: '어두운 말풍선 하나, 사업장별 숫자 1·3·12·13곳',
    screens: '홈 · 결과 · 공고 상세',
    switches: ['nf', 'long']
  },
  {
    href: '/preview/parts/chip-select',
    title: '칩 펼침',
    summary:
      '지금 값을 보이는 칩과 펼침 한 꼴 — 하나 고르기(누르면 바로)와 여러 개 고르기(초기화 · 적용)',
    screens: '공고 상세 · 결과',
    switches: ['nf', 'long']
  }
] as const satisfies readonly PreviewPart[];
